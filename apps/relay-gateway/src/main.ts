/**
 * Process entry: read configuration from the environment, load (or create) the token
 * key and the registry snapshot, and serve.
 *
 *   PORT                  listen port (default 7331)
 *   HOST                  listen address (default 0.0.0.0)
 *   RELAY_URL             upstream relay, private network (default ws://relay:7330)
 *   GATEWAY_SECRET        token key, >= 32 bytes as hex or base64url; or
 *   GATEWAY_SECRET_FILE   file holding it, generated (mode 0600) when absent
 *                         (default /var/lib/relay-gateway/secret)
 *   GATEWAY_STATE_FILE    registry snapshot (default /var/lib/relay-gateway/state.json;
 *                         empty string disables persistence)
 *   TOKEN_TTL_SEC         token lifetime (default 120)
 *   SESSION_MAX_HOURS     connection lifetime before a forced re-auth (default 12)
 *   RECLAIM_IDLE_SEC      idle time before an identity may move to a new device (default 300)
 *   TRUST_PROXY           1 = take the client address from X-Forwarded-For (default 0)
 *   ALLOWED_ORIGINS       comma-separated browser origins (default: any)
 *   MAX_CONN_PER_IP       open WebSockets per client address (default 64)
 *   MAX_CONN              authenticated WebSockets in total (hosts get 40 more); keep
 *                         MAX_CONN + 40 below the relay's --max-sessions
 *                         (default 420)
 *   MAX_CONN_PER_ROOM     non-host WebSockets per room (default 300)
 *   MAX_VIEWER_CONN_PER_ROOM  audience + display WebSockets per room (default 120)
 *   MAX_CONN_PER_IP_PER_ROOM  WebSockets one client address may hold in one room (default 16)
 *   TOKEN_RATE / TOKEN_BURST     token requests per client address (default 1/s, 30)
 *   CONNECT_RATE / CONNECT_BURST WebSocket upgrades per client address (default 2/s, 40)
 *   NEW_ROOMS_PER_HOUR    new room codes one client address may claim (default 60, burst 5)
 *   MAX_VIEWERS_PER_ROOM  audience + display identities per room (default 200)
 */
import { randomBytes } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { createGateway } from './gateway'

const env = process.env
const num = (v: string | undefined, d: number) =>
  v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d

function parseKey(s: string): Buffer {
  const t = s.trim()
  const buf =
    /^[0-9a-f]+$/i.test(t) && t.length % 2 === 0
      ? Buffer.from(t, 'hex')
      : Buffer.from(t, 'base64url')
  if (buf.length < 32) throw new Error('GATEWAY_SECRET must decode to at least 32 bytes')
  return buf
}

function loadSecret(): Buffer {
  if (env.GATEWAY_SECRET) return parseKey(env.GATEWAY_SECRET)
  const file = env.GATEWAY_SECRET_FILE || '/var/lib/relay-gateway/secret'
  if (existsSync(file)) return parseKey(readFileSync(file, 'utf8'))
  mkdirSync(dirname(file), { recursive: true })
  const key = randomBytes(32)
  writeFileSync(file, key.toString('hex'), { mode: 0o600, flag: 'wx' })
  console.log(JSON.stringify({ event: 'secret.generated', file }))
  return key
}

const log = (event: string, data: Record<string, unknown> = {}) => {
  console.log(JSON.stringify({ t: new Date().toISOString(), event, ...data }))
}

const gateway = createGateway({
  relayUrl: env.RELAY_URL || 'ws://relay:7330',
  secret: loadSecret(),
  tokenTtlSec: num(env.TOKEN_TTL_SEC, 120),
  sessionMaxMs: num(env.SESSION_MAX_HOURS, 12) * 3600_000,
  trustProxy: env.TRUST_PROXY === '1' || env.TRUST_PROXY === 'true',
  allowedOrigins: (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  maxConnectionsPerIp: num(env.MAX_CONN_PER_IP, 64),
  maxConnections: num(env.MAX_CONN, 420),
  maxConnectionsPerRoom: num(env.MAX_CONN_PER_ROOM, 300),
  maxViewerConnectionsPerRoom: num(env.MAX_VIEWER_CONN_PER_ROOM, 120),
  maxConnectionsPerIpPerRoom: num(env.MAX_CONN_PER_IP_PER_ROOM, 16),
  issueRate: num(env.TOKEN_RATE, 1),
  issueBurst: num(env.TOKEN_BURST, 30),
  connectRate: num(env.CONNECT_RATE, 2),
  connectBurst: num(env.CONNECT_BURST, 40),
  newRoomRate: num(env.NEW_ROOMS_PER_HOUR, 60) / 3600,
  registry: {
    reclaimIdleMs: num(env.RECLAIM_IDLE_SEC, 300) * 1000,
    maxViewersPerRoom: num(env.MAX_VIEWERS_PER_ROOM, 200),
  },
  log,
})

// Registry snapshot: written when it changed, atomically, owner-readable only.
const stateFile = env.GATEWAY_STATE_FILE ?? '/var/lib/relay-gateway/state.json'
if (stateFile) {
  try {
    if (existsSync(stateFile)) {
      gateway.registry.load(JSON.parse(readFileSync(stateFile, 'utf8')), Date.now())
      log('state.loaded', { rooms: gateway.registry.roomCount })
    }
  } catch (e) {
    log('state.load-failed', { error: String(e) })
  }
}
let saved = -1
const save = () => {
  if (!stateFile || saved === gateway.registry.version) return
  try {
    mkdirSync(dirname(stateFile), { recursive: true })
    const tmp = `${stateFile}.tmp`
    writeFileSync(tmp, JSON.stringify(gateway.registry.toJSON()), { mode: 0o600 })
    chmodSync(tmp, 0o600)
    renameSync(tmp, stateFile)
    saved = gateway.registry.version
  } catch (e) {
    log('state.save-failed', { error: String(e) })
  }
}
const saver = setInterval(save, 3000)

const port = num(env.PORT, 7331)
gateway.server.listen(port, env.HOST || '0.0.0.0', () =>
  log('listening', { port, relay: env.RELAY_URL || 'ws://relay:7330' }),
)

const shutdown = () => {
  clearInterval(saver)
  save()
  gateway.close().finally(() => process.exit(0))
  setTimeout(() => process.exit(0), 5000).unref()
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
