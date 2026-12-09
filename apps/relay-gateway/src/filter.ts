/**
 * Per-frame authorization for a gated connection, as pure functions over decoded
 * CLASP messages. The proxy decodes every frame in both directions and asks:
 *
 *  - client → relay: may this grant send this message at all? ({@link inspectClient})
 *  - relay → client: which parts of this message may this grant see? ({@link filterServer})
 *
 * The relay→client filter is not optional politeness: CLASP v4.3.1 sends every new
 * session a snapshot of the ENTIRE relay state right after WELCOME, regardless of the
 * session's read scope. Filtering it here is what keeps one room's state out of another
 * room's phones.
 */
import { type RelayGrant, canRead, canSubscribe, canWrite } from '@doot-games/engine'
import type { Message, ParamValue } from '@clasp-to/core'

export type Verdict = { ok: true } | { ok: false; code: number; reason: string }

const ALLOW: Verdict = { ok: true }
const deny = (code: number, reason: string): Verdict => ({ ok: false, code, reason })

/** Inner message kinds a client may put inside a BUNDLE. */
const BUNDLEABLE = new Set(['SET', 'PUBLISH'])

export function inspectClient(msg: Message, grant: RelayGrant, depth = 0): Verdict {
  switch (msg.type) {
    case 'PING':
    case 'PONG':
    case 'SYNC':
    case 'UNSUBSCRIBE':
      return ALLOW
    case 'SUBSCRIBE':
      return canSubscribe(grant, msg.pattern) ? ALLOW : deny(301, 'subscription outside your room')
    case 'GET':
      return canRead(grant, msg.address) ? ALLOW : deny(301, 'read not permitted')
    case 'SET':
      if ((msg.lock || msg.unlock) && grant.role !== 'host') return deny(301, 'locks are host-only')
      return canWrite(grant, msg.address) ? ALLOW : deny(301, 'write not permitted')
    case 'PUBLISH':
      return canWrite(grant, msg.address) ? ALLOW : deny(301, 'write not permitted')
    case 'BUNDLE': {
      if (depth > 0 || !Array.isArray(msg.messages) || msg.messages.length > 64)
        return deny(400, 'bad bundle')
      for (const inner of msg.messages) {
        if (!BUNDLEABLE.has(inner.type)) return deny(301, 'bundle may only carry SET/PUBLISH')
        const v = inspectClient(inner, grant, depth + 1)
        if (!v.ok) return v
      }
      return ALLOW
    }
    case 'HELLO':
      return deny(400, 'already authenticated')
    default:
      // QUERY, ANNOUNCE, and anything else the app never sends: refuse.
      return deny(301, `${(msg as { type: string }).type} not permitted`)
  }
}

/** `null` = drop the frame; `'same'` = forward the original bytes; else re-encode. */
export type Filtered = null | 'same' | Message

export function filterServer(msg: Message, grant: RelayGrant): Filtered {
  switch (msg.type) {
    case 'SET':
    case 'PUBLISH':
      return canRead(grant, msg.address) ? 'same' : null
    case 'SNAPSHOT': {
      const params = (msg.params ?? []).filter((p: ParamValue) => canRead(grant, p.address))
      if (params.length === 0) return null
      if (params.length === msg.params.length) return 'same'
      return { type: 'SNAPSHOT', params }
    }
    case 'BUNDLE': {
      const kept: Message[] = []
      let changed = false
      for (const inner of msg.messages ?? []) {
        const f = filterServer(inner, grant)
        if (f === null) changed = true
        else if (f === 'same') kept.push(inner)
        else {
          kept.push(f)
          changed = true
        }
      }
      if (kept.length === 0) return null
      return changed ? { ...msg, messages: kept } : 'same'
    }
    case 'ACK':
    case 'ERROR':
      // Only ever about this session's own requests; an address the session may not
      // read never appears because the request was refused before reaching the relay.
      return msg.address === undefined ||
        canRead(grant, msg.address) ||
        canWrite(grant, msg.address)
        ? 'same'
        : null
    case 'WELCOME':
    case 'PONG':
    case 'PING':
    case 'SYNC':
      return 'same'
    default:
      // RESULT / ANNOUNCE / anything unexpected: not for gated clients.
      return null
  }
}
