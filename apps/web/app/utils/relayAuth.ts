/**
 * Client side of the relay authorization gateway (`apps/relay-gateway`).
 *
 * When a deployment runs the gateway (`NUXT_PUBLIC_RELAY_AUTH=1`), every relay socket
 * must open with a short-lived, room-scoped session token. These helpers fetch one
 * before every connect (the engine's relay client calls `token()` on each reconnect)
 * and keep the per-device identity key that proves "this phone is still Robin":
 *
 *  - host:     identified by the host tab's per-instance secret (useHostSession). If the
 *              code is already someone else's, a fresh code is picked and claimed.
 *  - player:   the gateway derives the pid from room + name and hands the first device a
 *              key; reconnects present it. Kept in sessionStorage when available and in
 *              memory regardless, so a blocked-storage embed still reconnects in-session.
 *  - audience / display: same, keyed by the spectator id.
 *
 * No gateway configured = none of this runs and the relay is used exactly as before.
 * Pure TS (no Nuxt imports), so it is unit-tested in node.
 */
import { makeRoomCode } from '@doot-games/engine'

export type GatedRole = 'host' | 'player' | 'audience' | 'display'

/** Why a token request failed. `fatal` errors stop the relay client reconnecting. */
export class RelayAuthError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly fatal: boolean,
  ) {
    super(
      code === 'subject-taken'
        ? 'That name is in use on another device in this room.'
        : code === 'revoked'
          ? 'The host removed you from this room.'
          : code === 'no-room'
            ? 'This room is not open.'
            : `Could not authorize with the game relay (${code}).`,
    )
    this.name = 'RelayAuthError'
  }
}

/** `ws(s)://host/clasp` → `http(s)://host/clasp`: the gateway serves both. */
export function relayAuthBase(relayUrl: string): string {
  const u = new URL(relayUrl)
  u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:'
  u.search = ''
  u.hash = ''
  return u.toString().replace(/\/$/, '')
}

export interface AuthDeps {
  fetch?: typeof fetch
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
}

const memoryKeys = new Map<string, string>()

function sessionStore(): AuthDeps['storage'] {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage
  } catch {
    return null
  }
}

function readKey(deps: AuthDeps, k: string): string | undefined {
  const mem = memoryKeys.get(k)
  if (mem) return mem
  try {
    return deps.storage?.getItem(k) ?? undefined
  } catch {
    return undefined
  }
}

function writeKey(deps: AuthDeps, k: string, v: string): void {
  memoryKeys.set(k, v)
  try {
    deps.storage?.setItem(k, v)
  } catch {
    /* storage blocked: memory copy still covers this session */
  }
}

interface TokenResponse {
  token: string
  exp: number
  room: string
  sub: string
  key?: string
}

async function request(
  base: string,
  path: string,
  body: unknown,
  deps: AuthDeps,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const f = deps.fetch ?? fetch
  const res = await f(`${base}/auth/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'omit',
    cache: 'no-store',
  })
  let json: Record<string, unknown> = {}
  try {
    json = (await res.json()) as Record<string, unknown>
  } catch {
    /* non-JSON error page */
  }
  return { status: res.status, body: json }
}

function failure(status: number, body: Record<string, unknown>): RelayAuthError {
  const code = typeof body.error === 'string' ? body.error : `http-${status}`
  // Identity lost to another device, removed by the host, or the room is gone: retrying
  // cannot help. Rate limits, capacity and network errors are worth retrying.
  const fatal =
    code === 'subject-taken' ||
    code === 'room-taken' ||
    code === 'revoked' ||
    code === 'no-room' ||
    code === 'bad-request'
  return new RelayAuthError(code, status, fatal)
}

export interface HostAuth {
  /** Token source for createClaspRelay. Claims the code (moving to a free one if taken). */
  token(): Promise<string>
  /** The code the gateway issued the host token for (after any move). */
  claimedRoom(): string | undefined
  /** Revoke (kick) or restore a player's identity in this room. */
  setRemoved(pid: string, removed: boolean): Promise<void>
  /** End the room: every token and connection for it dies. */
  close(): Promise<void>
}

export function createHostAuth(
  opts: { base: string; room: string; secret: string; makeCode?: () => string; maxMoves?: number },
  deps: AuthDeps = {},
): HostAuth {
  let room = opts.room
  let claimed: string | undefined
  const makeCode = opts.makeCode ?? (() => makeRoomCode())
  const maxMoves = opts.maxMoves ?? 20
  return {
    async token() {
      for (let i = 0; i <= maxMoves; i++) {
        const r = await request(
          opts.base,
          'token',
          { room, role: 'host', secret: opts.secret },
          deps,
        )
        if (r.status === 200) {
          claimed = room
          return (r.body as unknown as TokenResponse).token
        }
        // Someone else's room: only a host that has never connected may move codes;
        // a host that already holds a room must not silently jump to another one.
        if (r.status === 409 && r.body.error === 'room-taken' && claimed === undefined) {
          room = makeCode()
          continue
        }
        throw failure(r.status, r.body)
      }
      throw new RelayAuthError('room-taken', 409, true)
    },
    claimedRoom: () => claimed,
    async setRemoved(pid, removed) {
      const r = await request(
        opts.base,
        'revoke',
        { room: claimed ?? room, secret: opts.secret, sub: pid, restore: !removed },
        deps,
      )
      if (r.status !== 200) throw failure(r.status, r.body)
    },
    async close() {
      await request(opts.base, 'close', { room: claimed ?? room, secret: opts.secret }, deps)
    },
  }
}

export interface SubjectAuth {
  token(): Promise<string>
  /** The id the gateway bound this identity to (pid / audience id), once known. */
  subject(): string | undefined
}

export function createSubjectAuth(
  opts: {
    base: string
    room: string
    role: Exclude<GatedRole, 'host'>
    name?: string
    id?: string
  },
  deps: AuthDeps = { storage: sessionStore() },
): SubjectAuth {
  const who = opts.role === 'player' ? (opts.name ?? '').trim().toLowerCase() : (opts.id ?? '')
  const keyName = `doot-relay-key:${opts.room}:${opts.role}:${who}`
  let sub: string | undefined
  return {
    async token() {
      const key = readKey(deps, keyName)
      const body = {
        room: opts.room,
        role: opts.role,
        ...(opts.role === 'player' ? { name: opts.name } : { id: opts.id }),
        ...(key ? { key } : {}),
      }
      const r = await request(opts.base, 'token', body, deps)
      if (r.status !== 200) throw failure(r.status, r.body)
      const t = r.body as unknown as TokenResponse
      if (t.key) writeKey(deps, keyName, t.key)
      sub = t.sub
      return t.token
    },
    subject: () => sub,
  }
}

/** A spectator id in the shape the gateway accepts (`aud_<ROOM>_<random>`). */
export function newAudienceId(room: string): string {
  const rnd = globalThis.crypto?.getRandomValues
    ? Array.from(globalThis.crypto.getRandomValues(new Uint8Array(6)), (b) =>
        (b % 36).toString(36),
      ).join('')
    : Math.random().toString(36).slice(2, 10)
  return `aud_${room}_${rnd}`
}

/** For tests: forget in-memory device keys. */
export function _resetRelayAuthMemory(): void {
  memoryKeys.clear()
}
