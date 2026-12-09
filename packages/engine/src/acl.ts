/**
 * Relay access policy: who may read and write which room addresses.
 *
 * The CLASP relay itself is plain pub/sub and enforces nothing about rooms or
 * roles. When a deployment puts the relay behind the authorization gateway
 * (`apps/relay-gateway`), every client frame is checked against THIS policy
 * using the room-scoped grant carried by the connection's session token. The
 * policy lives in the engine, next to the address scheme it describes, so the
 * address layout and its permissions change together and are tested together.
 *
 * Pure functions only: no relay, no clock, no I/O.
 *
 * Roles:
 *  - host     the room's single authoritative writer; reads and writes the whole room.
 *  - player   writes only its own input/profile/ping/team, its own pid-keyed custom
 *             channels, and the delegated-driver command; reads the shared room state
 *             plus its own private channels (never another player's inputs or secret
 *             per-player content).
 *  - audience a spectator phone: its own heartbeat and audience votes.
 *  - display  a TV / watch screen: read-only apart from its own heartbeat and video
 *             stream signalling.
 */
import { ROOM_PREFIX } from './addresses'
import { ROOM_ALPHABET, DEFAULT_ROOM_CODE_LENGTH } from './identity'

export type RelayRole = 'host' | 'player' | 'audience' | 'display'

export const RELAY_ROLES: readonly RelayRole[] = ['host', 'player', 'audience', 'display']

/** What a session token grants: one role in one room, for one subject id. */
export interface RelayGrant {
  room: string
  role: RelayRole
  /** The connection's identity inside the room: the player's pid, the audience /
   *  display id, or `host`. Every self-scoped address must carry exactly this id. */
  sub: string
}

/** Custom-channel (`x/...`) key shapes only the host may write even though they
 *  carry a player's pid (host-assigned seats, telemetry, console assignments). */
const HOST_ONLY_X_FIRST = new Set(['seat', 'tele', 'assign'])
/** WebRTC signalling keys a viewer writes for itself (`offer` / `ice-host` are the
 *  stream source's, i.e. host-only). */
const VIEWER_RTC_LEAF = new Set(['answer', 'ice-view'])

/** The per-viewer nonce in a stream viewer id (see {@link viewerIdFor}). */
const VIEWER_NONCE = /^[a-z0-9]{1,12}$/
/** A player id, `p_<hash>` (see identity.playerId). */
const PLAYER_ID = /^p_[a-z0-9]{2,32}$/
/** An audience / display id, `aud_<ROOM>_<random>`. */
const AUDIENCE_ID = /^aud_[A-Z0-9]{4}_[a-z0-9]{1,16}$/

export function isRoomCode(code: string): boolean {
  if (typeof code !== 'string' || code.length !== DEFAULT_ROOM_CODE_LENGTH) return false
  for (const ch of code) if (!ROOM_ALPHABET.includes(ch)) return false
  return true
}

export function isPlayerId(id: string): boolean {
  return typeof id === 'string' && PLAYER_ID.test(id)
}

/** Whether `id` is a valid audience/display id FOR this room. */
export function isAudienceId(id: string, room: string): boolean {
  return typeof id === 'string' && AUDIENCE_ID.test(id) && id.slice(4, 8) === room
}

/**
 * Split an address into the room code and the path segments after it, or null when
 * the address is not inside a room namespace. Rejects anything that could confuse a
 * glob matcher or escape the prefix: empty segments, `.`/`..`, and wildcards.
 */
export function splitRoomAddress(address: string): { room: string; rest: string[] } | null {
  if (typeof address !== 'string' || address.length > 512) return null
  const prefix = `${ROOM_PREFIX}/`
  if (!address.startsWith(prefix)) return null
  const parts = address.slice(prefix.length).split('/')
  const room = parts[0] ?? ''
  if (!isRoomCode(room)) return null
  const rest = parts.slice(1)
  for (const seg of rest) {
    if (seg === '' || seg === '.' || seg === '..' || seg.includes('*')) return null
  }
  return { room, rest }
}

/** True when a viewer-owned WebRTC signalling key (`rtc/hello/<v>`, `rtc/<v>/answer`,
 *  `rtc/<v>/ice-view`) — any non-host role that can watch a stream may write these. */
function isViewerRtcWrite(x: string[], sub: string): boolean {
  if (x[0] !== 'rtc' || x.length !== 3) return false
  if (x[1] === 'hello') return isOwnViewerId(x[2] ?? '', sub)
  return isOwnViewerId(x[1] ?? '', sub) && VIEWER_RTC_LEAF.has(x[2] ?? '')
}

/**
 * A stream viewer id: `v_<subject>_<nonce>`. It names the connection that owns it, so
 * the gateway can tell whose it is: a viewer may only answer / send ICE for its own
 * viewer ids, never inject an answer into another viewer's (e.g. the TV's) stream.
 */
export function viewerIdFor(sub: string, nonce: string): string {
  return `v_${sub}_${nonce}`
}

/** Is `id` a stream viewer id belonging to subject `sub`? */
export function isOwnViewerId(id: string, sub: string): boolean {
  const prefix = `v_${sub}_`
  return typeof id === 'string' && sub.length > 0 && id.startsWith(prefix) && VIEWER_NONCE.test(id.slice(prefix.length))
}

/** Whether a player may write custom-channel key `x` (segments after `x/`). */
function playerMayWriteExtra(x: string[], pid: string): boolean {
  if (x.length === 0) return false
  if (isViewerRtcWrite(x, pid)) return true
  if (x[0] === 'rtc') return false
  if (HOST_ONLY_X_FIRST.has(x[0] ?? '')) return false
  // A player's own channel carries its pid as a segment (pick/<i>/<pid>,
  // drive/<pid>/cmd, smack/<turn>/<pid>/<victim>, ...). The FIRST pid-shaped segment
  // is the author: `smack/<turn>/<me>/<victim>` names a victim after the author, so a
  // player can never write a key whose author slot is someone else.
  const firstPid = x.find((s) => PLAYER_ID.test(s))
  return firstPid === pid
}

/** Whether a non-host may READ custom-channel key `x`: another player's pid-keyed
 *  channel (their answer, pick, seat) stays private to that player and the host. */
function mayReadExtra(x: string[], grant: RelayGrant): boolean {
  if (x[0] === 'rtc') return true
  const firstPid = x.find((s) => PLAYER_ID.test(s))
  if (!firstPid) return true
  return grant.role === 'player' && firstPid === grant.sub
}

/** May this grant read the concrete `address`? */
export function canRead(grant: RelayGrant, address: string): boolean {
  const parsed = splitRoomAddress(address)
  if (!parsed || parsed.room !== grant.room) return false
  if (grant.role === 'host') return true
  const [head, a, b, c] = parsed.rest
  switch (head) {
    case 'host':
      // host/ping is public liveness; host/session holds the host's claim secret.
      return a === 'ping' && parsed.rest.length === 2
    case 'input':
      // A player's submission: theirs alone (and the host's).
      return grant.role === 'player' && parsed.rest.length === 3 && b === grant.sub
    case 'avote':
      return grant.role === 'audience' && parsed.rest.length === 3 && b === grant.sub
    case 'round':
      // round/<i>/content/<pid>: the secret per-player content channel.
      if (b === 'content' && c !== undefined) {
        return grant.role === 'player' && parsed.rest.length === 4 && c === grant.sub
      }
      return true
    case 'x':
      return mayReadExtra(parsed.rest.slice(1), grant)
    default:
      return true
  }
}

/** May this grant write (SET or PUBLISH) the concrete `address`? */
export function canWrite(grant: RelayGrant, address: string): boolean {
  const parsed = splitRoomAddress(address)
  if (!parsed || parsed.room !== grant.room) return false
  if (grant.role === 'host') return true
  const rest = parsed.rest
  const [head, a, b] = rest
  if (grant.role === 'player') {
    switch (head) {
      case 'input':
        return rest.length === 3 && /^\d{1,4}$/.test(a ?? '') && b === grant.sub
      case 'player':
        return (
          rest.length === 3 && a === grant.sub && (b === 'profile' || b === 'ping' || b === 'team')
        )
      case 'control':
        // The delegated driver's intent; the host validates the driver before acting.
        return rest.length === 2 && a === 'command'
      case 'x':
        return playerMayWriteExtra(rest.slice(1), grant.sub)
      default:
        return false
    }
  }
  // audience + display
  if (head === 'audience') return rest.length === 3 && a === grant.sub && b === 'ping'
  if (head === 'avote') {
    return (
      grant.role === 'audience' && rest.length === 3 && /^\d{1,4}$/.test(a ?? '') && b === grant.sub
    )
  }
  if (head === 'x') return isViewerRtcWrite(rest.slice(1), grant.sub)
  return false
}

/**
 * May this grant SUBSCRIBE to `pattern`? A subscription is allowed when it stays
 * inside the grant's own room (the room segment is literal, never a wildcard);
 * individual deliveries are still filtered address-by-address with {@link canRead},
 * so a wide pattern like `/doot/ROOM/input/*\/*` only ever yields what the grant may
 * read.
 */
export function canSubscribe(grant: RelayGrant, pattern: string): boolean {
  if (typeof pattern !== 'string' || pattern.length > 512) return false
  const prefix = `${ROOM_PREFIX}/${grant.room}`
  if (pattern === prefix || pattern === `${prefix}/**`) return true
  if (!pattern.startsWith(`${prefix}/`)) return false
  const rest = pattern.slice(prefix.length + 1).split('/')
  for (const seg of rest) {
    if (seg === '' || seg === '.' || seg === '..') return false
    // Only whole-segment wildcards; `**` only as the final segment.
    if (seg.includes('*') && seg !== '*' && seg !== '**') return false
  }
  const dbl = rest.indexOf('**')
  return dbl === -1 || dbl === rest.length - 1
}
