import { beforeEach, describe, expect, it } from 'vitest'
import {
  RelayAuthError,
  _resetRelayAuthMemory,
  createHostAuth,
  createSubjectAuth,
  newAudienceId,
  relayAuthBase,
} from './relayAuth'

type Reply = { status: number; body: Record<string, unknown> }

function fakeFetch(replies: Reply[]) {
  const calls: { url: string; body: Record<string, unknown> }[] = []
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) })
    const r = replies.shift() ?? { status: 500, body: {} }
    return new Response(JSON.stringify(r.body), { status: r.status })
  }) as unknown as typeof fetch
  return { f, calls }
}

function memStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  }
}

beforeEach(() => _resetRelayAuthMemory())

describe('relayAuthBase', () => {
  it('maps the relay WebSocket URL to the gateway HTTP base', () => {
    expect(relayAuthBase('ws://192.168.1.91/clasp')).toBe('http://192.168.1.91/clasp')
    expect(relayAuthBase('wss://games.example/clasp/')).toBe('https://games.example/clasp')
  })
})

describe('createHostAuth', () => {
  it('moves to a fresh code when the first is taken, then stays put', async () => {
    const { f, calls } = fakeFetch([
      { status: 409, body: { error: 'room-taken' } },
      { status: 200, body: { token: 't1' } },
      { status: 409, body: { error: 'room-taken' } },
    ])
    const codes = ['WXYZ']
    const auth = createHostAuth(
      {
        base: 'http://g/clasp',
        room: 'ABCD',
        secret: 's'.repeat(20),
        makeCode: () => codes.shift() ?? 'QQQQ',
      },
      { fetch: f },
    )
    expect(await auth.token()).toBe('t1')
    expect(auth.claimedRoom()).toBe('WXYZ')
    expect(calls.map((c) => c.body.room)).toEqual(['ABCD', 'WXYZ'])
    // A host that already owns a room never silently jumps codes.
    await expect(auth.token()).rejects.toMatchObject({ code: 'room-taken', fatal: true })
  })

  it('revokes and restores players in the claimed room', async () => {
    const { f, calls } = fakeFetch([
      { status: 200, body: { token: 't' } },
      { status: 200, body: { ok: true } },
      { status: 200, body: { ok: true } },
    ])
    const auth = createHostAuth(
      { base: 'http://g/clasp', room: 'ABCD', secret: 's'.repeat(20) },
      { fetch: f },
    )
    await auth.token()
    await auth.setRemoved('p_x', true)
    await auth.setRemoved('p_x', false)
    expect(calls[1]).toMatchObject({
      url: 'http://g/clasp/auth/revoke',
      body: { room: 'ABCD', sub: 'p_x', restore: false },
    })
    expect(calls[2]?.body.restore).toBe(true)
  })
})

describe('createSubjectAuth', () => {
  it('keeps the device key and presents it on reconnect', async () => {
    const storage = memStorage()
    const { f, calls } = fakeFetch([
      { status: 200, body: { token: 't1', sub: 'p_1', key: 'device-key-0000000001' } },
      { status: 200, body: { token: 't2', sub: 'p_1', key: 'device-key-0000000001' } },
    ])
    const auth = createSubjectAuth(
      { base: 'http://g/clasp', room: 'ABCD', role: 'player', name: 'Robin' },
      { fetch: f, storage },
    )
    expect(await auth.token()).toBe('t1')
    expect(await auth.token()).toBe('t2')
    expect(calls[0]?.body.key).toBeUndefined()
    expect(calls[1]?.body.key).toBe('device-key-0000000001')
    expect(auth.subject()).toBe('p_1')
  })

  it('still reconnects in-session when storage is blocked', async () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {},
    }
    const { f, calls } = fakeFetch([
      { status: 200, body: { token: 't1', sub: 'p_1', key: 'device-key-0000000002' } },
      { status: 200, body: { token: 't2', sub: 'p_1' } },
    ])
    const auth = createSubjectAuth(
      { base: 'http://g/clasp', room: 'ABCD', role: 'player', name: 'Robin' },
      { fetch: f, storage: blocked },
    )
    await auth.token()
    await auth.token()
    expect(calls[1]?.body.key).toBe('device-key-0000000002')
  })

  it('classifies failures: lost identity and kicks are fatal, rate limits are not', async () => {
    const { f } = fakeFetch([
      { status: 409, body: { error: 'subject-taken' } },
      { status: 403, body: { error: 'revoked' } },
      { status: 429, body: { error: 'rate-limited' } },
    ])
    const auth = createSubjectAuth(
      { base: 'http://g/clasp', room: 'ABCD', role: 'player', name: 'Robin' },
      { fetch: f, storage: null },
    )
    for (const [code, fatal] of [
      ['subject-taken', true],
      ['revoked', true],
      ['rate-limited', false],
    ] as const) {
      const e = await auth.token().catch((x) => x)
      expect(e).toBeInstanceOf(RelayAuthError)
      expect(e).toMatchObject({ code, fatal })
    }
  })
})

describe('newAudienceId', () => {
  it('matches the gateway id shape for the room', () => {
    expect(newAudienceId('ABCD')).toMatch(/^aud_ABCD_[a-z0-9]{6}$/)
  })
})
