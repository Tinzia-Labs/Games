/**
 * Short-lived, room-scoped session tokens.
 *
 * Format: `dgt1.<base64url(JSON claims)>.<base64url(HMAC-SHA256)>`. The gateway is
 * both issuer and verifier, so a symmetric MAC is enough; the key never leaves the
 * gateway. A token only gets a connection through the HELLO; after that the
 * connection lives as long as the registry says the subject is still valid (see
 * registry.ts), which is how revocation reaches live sockets.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { RELAY_ROLES, type RelayGrant, type RelayRole } from '@doot-games/engine'

const PREFIX = 'dgt1'

export interface TokenClaims extends RelayGrant {
  /** Claim generation: bumped when a subject is re-claimed or revoked, so every
   *  token minted for an earlier holder stops verifying. */
  gen: number
  /** Issued-at / expiry, seconds since epoch. */
  iat: number
  exp: number
  jti: string
}

const b64 = (buf: Buffer) => buf.toString('base64url')

export function signToken(secret: Buffer, claims: TokenClaims): string {
  const body = b64(Buffer.from(JSON.stringify(claims), 'utf8'))
  const mac = createHmac('sha256', secret).update(`${PREFIX}.${body}`).digest()
  return `${PREFIX}.${body}.${b64(mac)}`
}

export type VerifyResult =
  | { ok: true; claims: TokenClaims }
  | { ok: false; reason: 'malformed' | 'signature' | 'expired' }

export function verifyToken(secret: Buffer, token: unknown, nowMs: number): VerifyResult {
  if (typeof token !== 'string' || token.length > 2048) return { ok: false, reason: 'malformed' }
  const parts = token.split('.')
  if (parts.length !== 3 || parts[0] !== PREFIX) return { ok: false, reason: 'malformed' }
  const [, body = '', sig = ''] = parts
  const expected = createHmac('sha256', secret).update(`${PREFIX}.${body}`).digest()
  let given: Buffer
  try {
    given = Buffer.from(sig, 'base64url')
  } catch {
    return { ok: false, reason: 'malformed' }
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return { ok: false, reason: 'signature' }
  let claims: unknown
  try {
    claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
  } catch {
    return { ok: false, reason: 'malformed' }
  }
  if (!isClaims(claims)) return { ok: false, reason: 'malformed' }
  if (claims.exp * 1000 <= nowMs) return { ok: false, reason: 'expired' }
  return { ok: true, claims }
}

function isClaims(c: unknown): c is TokenClaims {
  if (!c || typeof c !== 'object') return false
  const o = c as Record<string, unknown>
  return (
    typeof o.room === 'string' &&
    typeof o.sub === 'string' &&
    typeof o.role === 'string' &&
    (RELAY_ROLES as readonly string[]).includes(o.role as RelayRole) &&
    Number.isInteger(o.gen) &&
    Number.isFinite(o.iat) &&
    Number.isFinite(o.exp) &&
    typeof o.jti === 'string'
  )
}

export function newId(bytes = 16): string {
  return randomBytes(bytes).toString('base64url')
}
