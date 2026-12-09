/**
 * The relay authorization gateway: an HTTP token endpoint plus a WebSocket proxy that
 * sits between browsers and an UNMODIFIED upstream CLASP relay.
 *
 *   browser ──ws──▶ gateway ──ws──▶ clasp-relay (private network only)
 *
 * Every client connection must open with a CLASP HELLO carrying a session token issued
 * by `POST /auth/token`. The gateway verifies it, opens a dedicated upstream session for
 * that client (the token is stripped; the relay runs in its normal open mode, so upstream
 * compatibility is untouched), and then inspects every frame in both directions against
 * the room access policy (`@doot-games/engine` acl.ts). Connections are re-validated
 * continuously, so revocation and session expiry reach sockets that are already open.
 */
import { type IncomingMessage, type Server, type ServerResponse, createServer } from 'node:http'
import type { Duplex } from 'node:stream'
import { type Message, decode, decodeFrame, decodeMessageBinary, encode } from '@clasp-to/core'
import {
  type RelayGrant,
  type RelayRole,
  isAudienceId,
  isRoomCode,
  playerId,
} from '@doot-games/engine'
import { type RawData, WebSocket, WebSocketServer } from 'ws'
import { filterServer, inspectClient } from './filter'
import { KeyedLimiter, TokenBucket } from './ratelimit'
import { type IssueError, Registry, type RegistryOptions } from './registry'
import { type TokenClaims, newId, signToken, verifyToken } from './token'

export interface GatewayConfig {
  /** Upstream relay WebSocket URL (private network), e.g. ws://relay:7330. */
  relayUrl: string
  /** HMAC key for session tokens (>= 32 bytes). */
  secret: Buffer
  /** Session-token lifetime: how long a token can be used to OPEN a connection. */
  tokenTtlSec: number
  /** Absolute lifetime of one connection; the client then reconnects with a new token. */
  sessionMaxMs: number
  /** How often open connections are re-checked against the registry. */
  revalidateMs: number
  /** Use the client address from X-Forwarded-For (set when behind Caddy). */
  trustProxy: boolean
  /** If non-empty, browser requests must carry one of these Origins. */
  allowedOrigins: string[]
  maxConnectionsPerIp: number
  /** Authenticated client connections. Each opens its own upstream relay session, so
   *  keep this (plus {@link hostReserve}) below the relay's `--max-sessions`. */
  maxConnections: number
  /** Extra slots above {@link maxConnections} only a room's host may use, so a full
   *  gateway never locks a host out of its own room. */
  hostReserve: number
  /** Non-host connections per room (the host is never counted against it). */
  maxConnectionsPerRoom: number
  /** Audience + display connections per room: well below the room cap, so spectators
   *  can never fill a room against its players. */
  maxViewerConnectionsPerRoom: number
  /** Live connections per identity (a reload briefly overlaps old and new socket). */
  maxConnectionsPerSubject: number
  /** Connections one client address may hold in one room: with free names, this is what
   *  makes filling a room with made-up players cost many addresses, not one. */
  maxConnectionsPerIpPerRoom: number
  /** Host connections one client address may hold across all rooms, so made-up rooms
   *  cannot use up the host reserve. */
  maxHostConnectionsPerIp: number
  /** Sockets that have not yet presented a token, and how long they may take. */
  maxUnauthenticated: number
  helloTimeoutMs: number
  maxFrameBytes: number
  /** Bytes queued for a connection whose upstream session is still opening. */
  maxPendingBytes: number
  /** Token requests per IP: sustained rate and burst. */
  issueRate: number
  issueBurst: number
  /** Claims of a NEW room code per IP: sustained rate (per second) and burst. */
  newRoomRate: number
  newRoomBurst: number
  /** WebSocket upgrades per IP: sustained rate and burst. */
  connectRate: number
  connectBurst: number
  /** Client messages per connection: sustained rate and burst (host gets 5x). */
  msgRate: number
  msgBurst: number
  /** Close a connection after this many refused frames. */
  maxViolations: number
  registry?: Partial<RegistryOptions>
  log?: (event: string, data?: Record<string, unknown>) => void
  now?: () => number
}

export const DEFAULT_CONFIG: Omit<GatewayConfig, 'relayUrl' | 'secret'> = {
  tokenTtlSec: 120,
  sessionMaxMs: 12 * 3600_000,
  revalidateMs: 2000,
  trustProxy: false,
  allowedOrigins: [],
  maxConnectionsPerIp: 64,
  maxConnections: 420,
  hostReserve: 40,
  maxConnectionsPerRoom: 300,
  maxViewerConnectionsPerRoom: 120,
  maxConnectionsPerSubject: 2,
  maxConnectionsPerIpPerRoom: 16,
  maxHostConnectionsPerIp: 4,
  maxUnauthenticated: 100,
  helloTimeoutMs: 3000,
  // The largest well-formed CLASP frame: 12-byte header (with timestamp) + 65535.
  maxFrameBytes: 12 + 65_535,
  maxPendingBytes: 256 * 1024,
  issueRate: 1,
  issueBurst: 30,
  newRoomRate: 1 / 60,
  newRoomBurst: 5,
  connectRate: 2,
  connectBurst: 40,
  msgRate: 60,
  msgBurst: 240,
  maxViolations: 50,
}

/** Close codes the browser client sees (4xxx = application-defined). */
export const CLOSE = {
  badRequest: 4400,
  unauthorized: 4401,
  forbidden: 4403,
  rate: 4429,
  expired: 4440,
  upstream: 4502,
} as const

const HTTP_STATUS: Record<IssueError | 'rate-limited', number> = {
  'bad-request': 400,
  forbidden: 403,
  revoked: 403,
  'no-room': 404,
  'room-taken': 409,
  'subject-taken': 409,
  capacity: 503,
  'rate-limited': 429,
}

const MAX_NAME = 40

interface Conn {
  ws: WebSocket
  ip: string
  claims: TokenClaims | null
  upstream: WebSocket | null
  pending: Buffer[]
  pendingBytes: number
  /** Counter keys this connection holds (released on close). */
  counted: string[]
  bucket: TokenBucket
  violations: number
  openedAt: number
  closed: boolean
}

export interface Gateway {
  server: Server
  registry: Registry
  /** Close every open connection belonging to `room` (optionally only `sub`). */
  disconnect(room: string, sub?: string): number
  connectionCount(): number
  close(): Promise<void>
}

export function createGateway(
  input: Partial<GatewayConfig> & Pick<GatewayConfig, 'relayUrl' | 'secret'>,
): Gateway {
  const cfg: GatewayConfig = { ...DEFAULT_CONFIG, ...input }
  if (cfg.secret.length < 32) throw new Error('gateway secret must be at least 32 bytes')
  const now = cfg.now ?? Date.now
  const log = cfg.log ?? (() => {})
  const registry = new Registry(cfg.registry)
  const issueLimiter = new KeyedLimiter(cfg.issueRate, cfg.issueBurst)
  const connectLimiter = new KeyedLimiter(cfg.connectRate, cfg.connectBurst)
  const newRoomLimiter = new KeyedLimiter(cfg.newRoomRate, cfg.newRoomBurst)
  const conns = new Set<Conn>()
  const perIp = new Map<string, number>()
  /** Live-connection counters keyed by scope (total / room / room viewers / subject). */
  const counts = new Map<string, number>()
  const count = (k: string) => counts.get(k) ?? 0
  const bump = (k: string, d: number) => {
    const n = count(k) + d
    if (n <= 0) counts.delete(k)
    else counts.set(k, n)
  }
  let unauthenticated = 0

  // ------------------------------------------------------------------ helpers

  const clientIp = (req: IncomingMessage): string => {
    if (cfg.trustProxy) {
      const xff = req.headers['x-forwarded-for']
      const list = (Array.isArray(xff) ? xff.join(',') : (xff ?? ''))
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      // The proxy in front of us appends the address it saw; take the last entry.
      const last = list[list.length - 1]
      if (last) return ipKey(last)
    }
    return ipKey(req.socket.remoteAddress ?? 'unknown')
  }

  const originAllowed = (req: IncomingMessage): boolean => {
    if (cfg.allowedOrigins.length === 0) return true
    const origin = req.headers.origin
    // Non-browser clients send no Origin; they still need a valid token.
    return origin === undefined || cfg.allowedOrigins.includes(origin)
  }

  const sendFrame = (ws: WebSocket, msg: Message) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(encode(msg))
  }

  const closeConn = (c: Conn, code: number, reason: string) => {
    if (c.closed) return
    c.closed = true
    conns.delete(c)
    const n = (perIp.get(c.ip) ?? 1) - 1
    if (n <= 0) perIp.delete(c.ip)
    else perIp.set(c.ip, n)
    for (const k of c.counted) bump(k, -1)
    if (c.claims) registry.detach(c.claims.room, c.claims.role, c.claims.sub, now())
    else unauthenticated--
    try {
      c.ws.close(code, reason)
    } catch {
      /* already gone */
    }
    try {
      c.upstream?.close()
    } catch {
      /* already gone */
    }
    log('ws.close', { ip: c.ip, room: c.claims?.room, role: c.claims?.role, code, reason })
  }

  const disconnect = (room: string, sub?: string): number => {
    let n = 0
    for (const c of conns) {
      if (c.claims?.room === room && (sub === undefined || c.claims.sub === sub)) {
        closeConn(c, CLOSE.forbidden, 'revoked')
        n++
      }
    }
    return n
  }

  // ------------------------------------------------------------------ HTTP

  const json = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    })
    res.end(JSON.stringify(body))
  }

  const readJson = (req: IncomingMessage): Promise<Record<string, unknown> | null> =>
    new Promise((resolve) => {
      const type = String(req.headers['content-type'] ?? '')
      if (!type.startsWith('application/json')) return resolve(null)
      let size = 0
      const chunks: Buffer[] = []
      req.on('data', (c: Buffer) => {
        size += c.length
        if (size > 4096) {
          resolve(null)
          req.destroy()
          return
        }
        chunks.push(c)
      })
      req.on('end', () => {
        try {
          const v = JSON.parse(Buffer.concat(chunks).toString('utf8'))
          resolve(
            v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null,
          )
        } catch {
          resolve(null)
        }
      })
      req.on('error', () => resolve(null))
    })

  const issue = (body: Record<string, unknown>, ip: string): { status: number; body: unknown } => {
    const t = now()
    const room = typeof body.room === 'string' ? body.room.toUpperCase() : ''
    const role = body.role as RelayRole
    if (!isRoomCode(room)) return { status: 400, body: { error: 'bad-request' } }
    let sub: string
    let result: ReturnType<Registry['issueHost']>
    if (role === 'host') {
      sub = 'host'
      // Claiming a NEW code is the one request that grows the registry by a whole
      // room, so it has its own, much tighter, per-address budget.
      if (!registry.hasRoom(room) && !newRoomLimiter.take(ip, t))
        return { status: 429, body: { error: 'rate-limited' } }
      result = registry.issueHost(room, body.secret, t)
    } else if (role === 'player') {
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      if (!name || name.length > MAX_NAME) return { status: 400, body: { error: 'bad-request' } }
      sub = playerId(room, name)
      result = registry.issueSubject(room, 'player', sub, body.key, t)
    } else if (role === 'audience' || role === 'display') {
      sub = typeof body.id === 'string' ? body.id : ''
      if (!isAudienceId(sub, room)) return { status: 400, body: { error: 'bad-request' } }
      result = registry.issueSubject(room, role, sub, body.key, t)
    } else {
      return { status: 400, body: { error: 'bad-request' } }
    }
    if (!result.ok) return { status: HTTP_STATUS[result.error], body: { error: result.error } }
    const iat = Math.floor(t / 1000)
    const claims: TokenClaims = {
      room,
      role,
      sub,
      gen: result.gen,
      iat,
      exp: iat + cfg.tokenTtlSec,
      jti: newId(9),
    }
    return {
      status: 200,
      body: {
        token: signToken(cfg.secret, claims),
        exp: claims.exp,
        room,
        role,
        sub,
        ...(result.key ? { key: result.key } : {}),
      },
    }
  }

  const handleHttp = async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', 'http://gateway')
    const path = url.pathname.replace(/^\/clasp/, '') || '/'
    if (req.method === 'GET' && path === '/healthz')
      return json(res, 200, { ok: true, rooms: registry.roomCount, connections: conns.size })
    if (req.method !== 'POST' || !path.startsWith('/auth/'))
      return json(res, 404, { error: 'not-found' })
    if (!originAllowed(req)) return json(res, 403, { error: 'forbidden' })
    const ip = clientIp(req)
    if (!issueLimiter.take(ip, now())) {
      log('http.rate-limited', { ip, path })
      return json(res, 429, { error: 'rate-limited' })
    }
    const body = await readJson(req)
    if (!body) return json(res, 400, { error: 'bad-request' })
    const room = typeof body.room === 'string' ? body.room.toUpperCase() : ''
    switch (path) {
      case '/auth/token': {
        const out = issue(body, ip)
        log('token', { ip, room, role: body.role, status: out.status })
        return json(res, out.status, out.body)
      }
      case '/auth/revoke': {
        const restore = body.restore === true
        const sub = typeof body.sub === 'string' ? body.sub : ''
        if (!registry.setRevoked(room, body.secret, sub, !restore, now()))
          return json(res, 403, { error: 'forbidden' })
        const closed = restore ? 0 : disconnect(room, sub)
        log('revoke', { ip, room, sub, restore, closed })
        return json(res, 200, { ok: true, closed })
      }
      case '/auth/close': {
        if (!registry.closeRoom(room, body.secret)) return json(res, 403, { error: 'forbidden' })
        const closed = disconnect(room)
        log('room.close', { ip, room, closed })
        return json(res, 200, { ok: true, closed })
      }
      default:
        return json(res, 404, { error: 'not-found' })
    }
  }

  const server = createServer((req, res) => {
    handleHttp(req, res).catch((e) => {
      log('http.error', { error: String(e) })
      if (!res.headersSent) json(res, 500, { error: 'internal' })
    })
  })

  // ------------------------------------------------------------------ WebSocket

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: cfg.maxFrameBytes,
    handleProtocols: (protocols) => (protocols.has('clasp') ? 'clasp' : false),
  })

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const path = new URL(req.url ?? '/', 'http://gateway').pathname
    const ip = clientIp(req)
    const reject = (status: number, text: string) => {
      socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)
      socket.destroy()
    }
    if (path !== '/' && path !== '/clasp') return reject(404, 'Not Found')
    if (!originAllowed(req)) return reject(403, 'Forbidden')
    if (
      unauthenticated >= cfg.maxUnauthenticated ||
      (perIp.get(ip) ?? 0) >= cfg.maxConnectionsPerIp ||
      !connectLimiter.take(ip, now())
    ) {
      log('ws.rate-limited', { ip })
      return reject(429, 'Too Many Requests')
    }
    wss.handleUpgrade(req, socket, head, (ws) => onConnection(ws, ip))
  })

  const onConnection = (ws: WebSocket, ip: string) => {
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1)
    const c: Conn = {
      ws,
      ip,
      claims: null,
      upstream: null,
      pending: [],
      pendingBytes: 0,
      counted: [],
      bucket: new TokenBucket(cfg.msgRate, cfg.msgBurst, now()),
      violations: 0,
      openedAt: now(),
      closed: false,
    }
    conns.add(c)
    unauthenticated++
    const helloTimer = setTimeout(() => {
      if (!c.claims) closeConn(c, CLOSE.unauthorized, 'no hello')
    }, cfg.helloTimeoutMs)

    ws.on('message', (data: RawData, isBinary: boolean) => {
      if (c.closed) return
      const buf = Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data as ArrayBuffer)
      if (!isBinary && !c.claims) return closeConn(c, CLOSE.badRequest, 'binary frames only')
      const msg = strictDecode(buf)
      if (!msg) return closeConn(c, CLOSE.badRequest, 'undecodable frame')
      if (!c.claims) return onHello(c, msg, helloTimer)
      if (!c.bucket.take(now())) {
        c.violations++
        sendFrame(ws, { type: 'ERROR', code: 429, message: 'rate limit exceeded' })
        if (c.violations > cfg.maxViolations) closeConn(c, CLOSE.rate, 'rate limit')
        return
      }
      const verdict = inspectClient(msg, c.claims)
      if (!verdict.ok) {
        c.violations++
        const address =
          'address' in msg && typeof msg.address === 'string'
            ? msg.address
            : 'pattern' in msg
              ? msg.pattern
              : undefined
        log('frame.denied', {
          ip,
          room: c.claims.room,
          role: c.claims.role,
          sub: c.claims.sub,
          type: msg.type,
          address,
          reason: verdict.reason,
        })
        sendFrame(ws, {
          type: 'ERROR',
          code: verdict.code,
          message: verdict.reason,
          ...(address ? { address } : {}),
        })
        if (c.violations > cfg.maxViolations)
          closeConn(c, CLOSE.forbidden, 'too many denied frames')
        return
      }
      if (c.upstream?.readyState === WebSocket.OPEN) c.upstream.send(buf)
      else if (c.pendingBytes + buf.length <= cfg.maxPendingBytes) {
        c.pending.push(buf)
        c.pendingBytes += buf.length
      } else closeConn(c, CLOSE.rate, 'upstream backlog')
    })
    ws.on('close', () => closeConn(c, 1000, 'client closed'))
    ws.on('error', () => closeConn(c, 1011, 'client error'))
  }

  const onHello = (c: Conn, msg: Message, helloTimer: ReturnType<typeof setTimeout>) => {
    clearTimeout(helloTimer)
    if (msg.type !== 'HELLO') {
      sendFrame(c.ws, { type: 'ERROR', code: 300, message: 'Authentication required' })
      return closeConn(c, CLOSE.unauthorized, 'expected hello')
    }
    const v = verifyToken(cfg.secret, msg.token, now())
    if (!v.ok) {
      const expired = v.reason === 'expired'
      sendFrame(c.ws, {
        type: 'ERROR',
        code: expired ? 302 : 300,
        message: expired ? 'Token has expired' : 'Invalid token',
      })
      log('hello.rejected', { ip: c.ip, reason: v.reason })
      return closeConn(c, expired ? CLOSE.expired : CLOSE.unauthorized, v.reason)
    }
    if (!registry.isValid(v.claims)) {
      sendFrame(c.ws, { type: 'ERROR', code: 300, message: 'Session revoked' })
      log('hello.rejected', {
        ip: c.ip,
        reason: 'revoked',
        room: v.claims.room,
        sub: v.claims.sub,
      })
      return closeConn(c, CLOSE.forbidden, 'revoked')
    }
    const { room, role, sub } = v.claims
    const isHost = role === 'host'
    const isViewer = role === 'audience' || role === 'display'
    const keys = [
      'total',
      `sub:${room}|${sub}`,
      // The host is capped by its own per-address key, never by the room's: phones
      // sharing the host's network must not be able to lock it out.
      ...(isHost ? [`iph:${c.ip}`] : [`ipr:${c.ip}|${room}`]),
      ...(isHost ? [] : [`room:${room}`]),
      ...(isViewer ? [`view:${room}`] : []),
    ]
    const full =
      count('total') >= cfg.maxConnections + (isHost ? cfg.hostReserve : 0)
        ? 'gateway-full'
        : count(`sub:${room}|${sub}`) >= cfg.maxConnectionsPerSubject
          ? 'identity-busy'
          : (
                isHost
                  ? count(`iph:${c.ip}`) >= cfg.maxHostConnectionsPerIp
                  : count(`ipr:${c.ip}|${room}`) >= cfg.maxConnectionsPerIpPerRoom
              )
            ? 'address-busy'
            : !isHost && count(`room:${room}`) >= cfg.maxConnectionsPerRoom
              ? 'room-full'
              : isViewer && count(`view:${room}`) >= cfg.maxViewerConnectionsPerRoom
                ? 'spectators-full'
                : null
    if (full) {
      sendFrame(c.ws, { type: 'ERROR', code: 503, message: 'Room is full' })
      log('hello.rejected', { ip: c.ip, reason: full, room, role })
      return closeConn(c, CLOSE.rate, full)
    }
    c.claims = v.claims
    unauthenticated--
    for (const k of keys) bump(k, 1)
    c.counted = keys
    // Hosts publish a whole round's state in bursts; give them more headroom.
    if (v.claims.role === 'host')
      c.bucket = new TokenBucket(cfg.msgRate * 5, cfg.msgBurst * 5, now())
    registry.attach(v.claims.room, v.claims.role, v.claims.sub, now())
    log('ws.open', { ip: c.ip, room: v.claims.room, role: v.claims.role, sub: v.claims.sub })

    const grant: RelayGrant = { room: v.claims.room, role: v.claims.role, sub: v.claims.sub }
    const up = new WebSocket(cfg.relayUrl, 'clasp', { maxPayload: 32 * 1024 * 1024 })
    c.upstream = up
    up.on('open', () => {
      if (c.closed) return up.close()
      // Upstream sees an ordinary open-mode HELLO: the bearer token never leaves here.
      const { token: _drop, ...hello } = msg
      up.send(encode({ ...hello, name: `${grant.role}:${grant.sub}` }))
      for (const b of c.pending) up.send(b)
      c.pending = []
      c.pendingBytes = 0
    })
    up.on('message', (data: RawData) => {
      if (c.closed) return
      const buf = Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data as ArrayBuffer)
      let m: Message
      try {
        // The relay is trusted and the browser decodes these bytes with this same codec.
        m = decode(buf)
      } catch {
        return
      }

      const f = filterServer(m, grant)
      if (f === null) return
      if (c.ws.bufferedAmount > 8 * 1024 * 1024) return closeConn(c, CLOSE.rate, 'client too slow')
      c.ws.send(f === 'same' ? buf : encode(f))
    })
    up.on('close', () => closeConn(c, CLOSE.upstream, 'relay closed'))
    up.on('error', () => closeConn(c, CLOSE.upstream, 'relay error'))
  }

  // Continuous re-validation: revocation, room close, claim takeover, session age.
  const sweep = setInterval(() => {
    const t = now()
    for (const c of conns) {
      if (!c.claims) continue
      if (!registry.isValid(c.claims)) closeConn(c, CLOSE.forbidden, 'revoked')
      else if (t - c.openedAt > cfg.sessionMaxMs) closeConn(c, CLOSE.expired, 'session expired')
    }
    registry.prune(t)
    issueLimiter.sweep(t)
    connectLimiter.sweep(t)
    newRoomLimiter.sweep(t)
  }, cfg.revalidateMs)
  sweep.unref?.()

  return {
    server,
    registry,
    disconnect,
    connectionCount: () => conns.size,
    close: () =>
      new Promise<void>((resolve) => {
        clearInterval(sweep)
        for (const c of [...conns]) closeConn(c, 1001, 'shutting down')
        wss.close()
        server.close(() => resolve())
      }),
  }
}

/**
 * Rate-limit key for a client address. IPv6 hosts usually get a whole /64, so keying
 * on the full address would let one host rotate through 2^64 "clients"; group by /64.
 */
export function ipKey(ip: string): string {
  const a = ip.startsWith('::ffff:') && ip.includes('.') ? ip.slice(7) : ip
  if (!a.includes(':')) return a
  const [head = '', tail = ''] = a.split('::')
  const h = head ? head.split(':') : []
  const t = tail ? tail.split(':') : []
  const groups = a.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h
  return `${groups
    .slice(0, 4)
    .map((g) => (Number.parseInt(g, 16) || 0).toString(16))
    .join(':')}::/64`
}

/**
 * Decode one CLASP frame, or null. Stricter than the codec: the WebSocket message must
 * be exactly one frame (no trailing bytes) and carry the binary encoding, not the
 * legacy msgpack form, so the bytes forwarded are exactly the bytes that were checked
 * and the relay cannot read a different message out of them.
 */
export function strictDecode(buf: Buffer): Message | null {
  try {
    const f = decodeFrame(buf)
    if (buf.length !== (f.flags.hasTimestamp ? 12 : 4) + f.payload.length) return null
    const first = f.payload[0]
    if (first === undefined || (first & 0xf0) === 0x80 || first === 0xde || first === 0xdf)
      return null
    return decodeMessageBinary(f.payload) as Message
  } catch {
    return null
  }
}
