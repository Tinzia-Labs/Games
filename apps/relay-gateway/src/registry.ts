/**
 * The gateway's ephemeral authorization state: which room codes are claimed by which
 * host, which in-room identities (player pids, audience/display ids) are claimed by
 * which device, and which have been revoked.
 *
 * Only hashes of the bearer secrets are kept. The state is small and is snapshotted to
 * the gateway's own volume so a gateway restart does not hand a live room code (or a
 * player's name) to whoever asks first. Nothing here is game state: that stays on the
 * relay, and the application database is never touched.
 *
 * Identity claims:
 *  - host:   the room code belongs to whoever first presented a host secret for it (the
 *            host tab's per-instance token). A reload presents the same secret.
 *  - player / audience / display: the first device to ask for an identity receives a
 *            random device key; a later request for the same identity must present it.
 *            An identity whose holder has had no live connection for `reclaimIdleMs`
 *            may be re-claimed by a new device (a phone that died, a cleared tab); the
 *            claim generation bumps, so every token issued to the old holder dies.
 *  - revoke: the host can revoke an identity (kick). Its tokens stop verifying, its live
 *            connections are closed, and it cannot be re-claimed until restored.
 */
import { createHash, timingSafeEqual } from 'node:crypto'
import { type RelayRole, isRoomCode } from '@doot-games/engine'
import { newId } from './token'

export interface RegistryOptions {
  reclaimIdleMs: number
  roomTtlMs: number
  /** A room whose host never opened a connection is dropped after this long. */
  unclaimedRoomTtlMs: number
  /** An identity that was issued a token but never connected is dropped after this
   *  long, so minting identities without using them cannot fill a room. */
  unusedSubjectTtlMs: number
  maxRooms: number
  maxSubjectsPerRoom: number
  /** Cap on audience + display identities per room (they need no name, so they are
   *  the cheap ones to mint); players keep the rest of {@link maxSubjectsPerRoom}. */
  maxViewersPerRoom: number
}

export const DEFAULT_REGISTRY_OPTIONS: RegistryOptions = {
  reclaimIdleMs: 300_000,
  roomTtlMs: 8 * 3600_000,
  unclaimedRoomTtlMs: 10 * 60_000,
  unusedSubjectTtlMs: 5 * 60_000,
  maxRooms: 2000,
  maxSubjectsPerRoom: 600,
  maxViewersPerRoom: 200,
}

interface Subject {
  role: Exclude<RelayRole, 'host'>
  keyHash: string
  gen: number
  revoked: boolean
  lastSeen: number
  live: number
  /** Has this identity ever held a live connection? */
  used: boolean
}

interface Room {
  ownerHash: string
  gen: number
  lastSeen: number
  live: number
  /** Has the host ever held a live connection? */
  used: boolean
  subjects: Map<string, Subject>
}

export type IssueError =
  | 'bad-request'
  | 'room-taken'
  | 'no-room'
  | 'subject-taken'
  | 'revoked'
  | 'capacity'
  | 'forbidden'

export type IssueResult = { ok: true; gen: number; key?: string } | { ok: false; error: IssueError }

const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex')

function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a, 'hex')
  const y = Buffer.from(b, 'hex')
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y)
}

export function isHostSecret(s: unknown): s is string {
  return typeof s === 'string' && s.length >= 16 && s.length <= 200
}

export class Registry {
  private rooms = new Map<string, Room>()
  readonly opts: RegistryOptions
  /** Bumped on any change, so the persistence loop knows when to write. */
  version = 0

  constructor(opts: Partial<RegistryOptions> = {}) {
    this.opts = { ...DEFAULT_REGISTRY_OPTIONS, ...opts }
  }

  get roomCount(): number {
    return this.rooms.size
  }

  hasRoom(room: string): boolean {
    return this.rooms.has(room)
  }

  /** Claim (or re-present) a room code as its host. */
  issueHost(room: string, secret: unknown, now: number): IssueResult {
    if (!isRoomCode(room) || !isHostSecret(secret)) return { ok: false, error: 'bad-request' }
    const h = sha(secret)
    const r = this.rooms.get(room)
    if (!r) {
      if (this.rooms.size >= this.opts.maxRooms) return { ok: false, error: 'capacity' }
      this.rooms.set(room, {
        ownerHash: h,
        gen: 1,
        lastSeen: now,
        live: 0,
        used: false,
        subjects: new Map(),
      })
      this.version++
      return { ok: true, gen: 1 }
    }
    if (!sameHash(r.ownerHash, h)) return { ok: false, error: 'room-taken' }
    r.lastSeen = now
    return { ok: true, gen: r.gen }
  }

  /** Is `secret` this room's host secret? */
  isOwner(room: string, secret: unknown): boolean {
    const r = this.rooms.get(room)
    return !!r && isHostSecret(secret) && sameHash(r.ownerHash, sha(secret))
  }

  /** Claim (or re-present) an in-room identity for a non-host role. */
  issueSubject(
    room: string,
    role: Exclude<RelayRole, 'host'>,
    sub: string,
    key: unknown,
    now: number,
  ): IssueResult {
    const r = this.rooms.get(room)
    if (!r) return { ok: false, error: 'no-room' }
    const s = r.subjects.get(sub)
    const presented = typeof key === 'string' && key.length >= 16 && key.length <= 200 ? key : null
    if (s) {
      if (s.revoked) return { ok: false, error: 'revoked' }
      if (s.role !== role) return { ok: false, error: 'subject-taken' }
      if (presented && sameHash(s.keyHash, sha(presented))) {
        s.lastSeen = now
        r.lastSeen = now
        return { ok: true, gen: s.gen, key: presented }
      }
      if (s.live > 0 || now - s.lastSeen < this.opts.reclaimIdleMs)
        return { ok: false, error: 'subject-taken' }
      // The old holder has been gone long enough: hand the identity to this device.
      const fresh = newId(24)
      s.keyHash = sha(fresh)
      s.gen++
      s.lastSeen = now
      r.lastSeen = now
      this.version++
      return { ok: true, gen: s.gen, key: fresh }
    }
    if (r.subjects.size >= this.opts.maxSubjectsPerRoom) return { ok: false, error: 'capacity' }
    if (role !== 'player') {
      let viewers = 0
      for (const x of r.subjects.values()) if (x.role !== 'player') viewers++
      if (viewers >= this.opts.maxViewersPerRoom) return { ok: false, error: 'capacity' }
    }
    const fresh = newId(24)
    r.subjects.set(sub, {
      role,
      keyHash: sha(fresh),
      gen: 1,
      revoked: false,
      lastSeen: now,
      live: 0,
      used: false,
    })
    r.lastSeen = now
    this.version++
    return { ok: true, gen: 1, key: fresh }
  }

  /** Host revokes (or restores) an identity in its room. */
  setRevoked(room: string, secret: unknown, sub: string, revoked: boolean, now: number): boolean {
    const r = this.rooms.get(room)
    if (!r || !this.isOwner(room, secret)) return false
    if (typeof sub !== 'string' || sub.length === 0 || sub.length > 64) return false
    let s = r.subjects.get(sub)
    if (!s) {
      if (!revoked) return true
      // Revoking an identity nobody has claimed yet still blocks it.
      s = {
        role: 'player',
        keyHash: sha(newId()),
        gen: 0,
        revoked: true,
        lastSeen: now,
        live: 0,
        used: false,
      }
      r.subjects.set(sub, s)
    }
    if (revoked && !s.revoked) s.gen++ // every outstanding token dies
    s.revoked = revoked
    this.version++
    return true
  }

  /** Host ends the room: every identity and token for it dies. */
  closeRoom(room: string, secret: unknown): boolean {
    if (!this.isOwner(room, secret)) return false
    this.rooms.delete(room)
    this.version++
    return true
  }

  /** Is a connection holding these claims still entitled to stay connected? */
  isValid(c: { room: string; role: RelayRole; sub: string; gen: number }): boolean {
    const r = this.rooms.get(c.room)
    if (!r) return false
    if (c.role === 'host') return c.sub === 'host' && c.gen === r.gen
    const s = r.subjects.get(c.sub)
    return !!s && !s.revoked && s.role === c.role && s.gen === c.gen
  }

  attach(room: string, role: RelayRole, sub: string, now: number): void {
    const r = this.rooms.get(room)
    if (!r) return
    r.live++
    r.lastSeen = now
    if (role === 'host') r.used = true
    else {
      const s = r.subjects.get(sub)
      if (s) {
        s.live++
        s.used = true
        s.lastSeen = now
      }
    }
  }

  detach(room: string, role: RelayRole, sub: string, now: number): void {
    const r = this.rooms.get(room)
    if (!r) return
    r.live = Math.max(0, r.live - 1)
    r.lastSeen = now
    if (role !== 'host') {
      const s = r.subjects.get(sub)
      if (s) {
        s.live = Math.max(0, s.live - 1)
        s.lastSeen = now
      }
    }
    this.version++
  }

  /** Drop rooms idle (no connection, no token request) past the room TTL, rooms whose
   *  host never connected, and identities that were minted but never used. */
  prune(now: number): number {
    let n = 0
    for (const [code, r] of this.rooms) {
      const ttl = r.used ? this.opts.roomTtlMs : this.opts.unclaimedRoomTtlMs
      if (r.live === 0 && now - r.lastSeen > ttl) {
        this.rooms.delete(code)
        n++
        continue
      }
      for (const [sub, s] of r.subjects) {
        if (!s.used && !s.revoked && s.live === 0 && now - s.lastSeen > this.opts.unusedSubjectTtlMs) {
          r.subjects.delete(sub)
          n++
        }
      }
    }
    if (n) this.version++
    return n
  }

  /** Serializable snapshot (hashes only; live counts are reset on load). */
  toJSON(): unknown {
    return {
      v: 1,
      rooms: [...this.rooms].map(([code, r]) => ({
        code,
        ownerHash: r.ownerHash,
        gen: r.gen,
        lastSeen: r.lastSeen,
        used: r.used,
        subjects: [...r.subjects].map(([sub, s]) => ({
          sub,
          role: s.role,
          keyHash: s.keyHash,
          gen: s.gen,
          revoked: s.revoked,
          lastSeen: s.lastSeen,
          used: s.used,
        })),
      })),
    }
  }

  /** Restore from {@link toJSON}. Connections did not survive the restart, so every
   *  identity's idle clock starts at load time (its holder gets the full grace window
   *  to reconnect with its key before anyone else may claim it). */
  load(data: unknown, now: number): void {
    const d = data as { v?: number; rooms?: unknown[] } | null
    if (!d || d.v !== 1 || !Array.isArray(d.rooms)) return
    for (const raw of d.rooms) {
      const x = raw as Record<string, unknown>
      if (typeof x.code !== 'string' || !isRoomCode(x.code) || typeof x.ownerHash !== 'string')
        continue
      const subjects = new Map<string, Subject>()
      for (const sr of Array.isArray(x.subjects) ? x.subjects : []) {
        const s = sr as Record<string, unknown>
        if (typeof s.sub !== 'string' || typeof s.keyHash !== 'string') continue
        if (s.role !== 'player' && s.role !== 'audience' && s.role !== 'display') continue
        subjects.set(s.sub, {
          role: s.role,
          keyHash: s.keyHash,
          gen: Number(s.gen) || 0,
          revoked: s.revoked === true,
          lastSeen: now,
          live: 0,
          used: s.used !== false,
        })
      }
      this.rooms.set(x.code, {
        ownerHash: x.ownerHash,
        gen: Number(x.gen) || 1,
        lastSeen: Number(x.lastSeen) || now,
        live: 0,
        used: x.used !== false,
        subjects,
      })
    }
  }
}
