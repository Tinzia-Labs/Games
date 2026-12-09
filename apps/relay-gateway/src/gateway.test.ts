/**
 * Security regression tests for the relay gateway, end to end over real sockets:
 * browser-shaped clients → gateway → an in-process relay that, like clasp-relay v4.3.1,
 * broadcasts its whole state to every new session.
 */
import { randomBytes } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { Clasp, encode } from '@clasp-to/core'
import { addr, playerId } from '@doot-games/engine'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  CLOSE,
  type Gateway,
  type GatewayConfig,
  createGateway,
  ipKey,
  strictDecode,
} from './gateway'
import {
  type FakeRelay,
  type RawClient,
  allAddresses,
  rawClient,
  startFakeRelay,
} from './test-utils'
import { signToken } from './token'

const A = 'ABCD'
const B = 'WXYZ'
const HOST_SECRET_A = 'host-secret-room-a-0001'
const HOST_SECRET_B = 'host-secret-room-b-0002'

let relay: FakeRelay
let gw: Gateway
let base: string
let wsUrl: string
let clock = 0
const clients: RawClient[] = []

async function boot(cfg: Partial<GatewayConfig> = {}) {
  relay = await startFakeRelay()
  clock = Date.now()
  gw = createGateway({
    relayUrl: relay.url,
    secret: randomBytes(32),
    revalidateMs: 25,
    now: () => clock,
    ...cfg,
  })
  await new Promise<void>((r) => gw.server.listen(0, '127.0.0.1', () => r()))
  const { port } = gw.server.address() as AddressInfo
  base = `http://127.0.0.1:${port}`
  wsUrl = `ws://127.0.0.1:${port}/clasp`
}

async function post(
  path: string,
  body: unknown,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

async function tokenFor(
  body: Record<string, unknown>,
): Promise<{ token: string; key?: string; sub: string }> {
  const r = await post('/auth/token', body)
  if (r.status !== 200) throw new Error(`token ${r.status} ${JSON.stringify(r.body)}`)
  return r.body as { token: string; key?: string; sub: string }
}

async function connect(token?: string): Promise<RawClient> {
  const c = await rawClient(wsUrl, token)
  clients.push(c)
  return c
}

async function welcomed(token: string): Promise<RawClient> {
  const c = await connect(token)
  await c.waitFor((m) => m.type === 'WELCOME')
  return c
}

const hostToken = (room = A, secret = HOST_SECRET_A) =>
  tokenFor({ room, role: 'host', secret }).then((t) => t.token)
const isError = (code?: number) => (m: { type: string; code?: number }) =>
  m.type === 'ERROR' && (code === undefined || m.code === code)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

beforeEach(async () => {
  await boot()
})

afterEach(async () => {
  for (const c of clients.splice(0)) c.close()
  await gw.close()
  await relay.close()
})

describe('connection authentication', () => {
  it('refuses a client that presents no token', async () => {
    const c = await connect()
    await c.waitFor(isError(300))
    expect((await c.closed).code).toBe(CLOSE.unauthorized)
    expect(c.messages.some((m) => m.type === 'WELCOME' || m.type === 'SNAPSHOT')).toBe(false)
  })

  it('refuses garbage and forged tokens', async () => {
    const g = await connect('dgt1.not.valid')
    expect((await g.closed).code).toBe(CLOSE.unauthorized)
    const forged = signToken(randomBytes(32), {
      room: A,
      role: 'host',
      sub: 'host',
      gen: 1,
      iat: 0,
      exp: 4e9,
      jti: 'x',
    })
    await hostToken() // the room exists, so only the signature can fail
    const f = await connect(forged)
    expect((await f.closed).code).toBe(CLOSE.unauthorized)
  })

  it('refuses an expired token', async () => {
    const t = await hostToken()
    clock += 121_000
    const c = await connect(t)
    await c.waitFor(isError(302))
    expect((await c.closed).code).toBe(CLOSE.expired)
  })

  it('strips the bearer token before the upstream relay sees the session', async () => {
    const c = await welcomed(await hostToken())
    c.send({ type: 'SET', address: addr.phase(A), value: 'lobby' })
    await wait(80)
    expect(relay.writes.map((w) => w.address)).toContain(addr.phase(A))
  })

  it('expires a connection after the session lifetime', async () => {
    await gw.close()
    await relay.close()
    await boot({ sessionMaxMs: 50 })
    const c = await welcomed(await hostToken())
    clock += 100
    expect((await c.closed).code).toBe(CLOSE.expired)
  })
})

describe('upstream client compatibility', () => {
  it('the stock @clasp-to/core client plays through the gateway with a token', async () => {
    const hostT = await hostToken()
    const p = await tokenFor({ room: A, role: 'player', name: 'Robin' })
    const host = new Clasp(wsUrl, { name: 'host', token: hostT, reconnect: false })
    const player = new Clasp(wsUrl, { name: 'player', token: p.token, reconnect: false })
    await host.connect()
    await player.connect()
    try {
      const got = new Promise((resolve) => player.on(addr.phase(A), (v) => resolve(v)))
      const input = new Promise((resolve) => host.on(addr.input(A, 0, p.sub), (v) => resolve(v)))
      await wait(50)
      host.set(addr.phase(A), 'active')
      expect(await got).toBe('active')
      player.set(addr.input(A, 0, p.sub), { pick: 1 })
      expect(await input).toEqual({ pick: 1 })
    } finally {
      host.close()
      player.close()
    }
  })

  it('the stock client without a token is refused', async () => {
    await hostToken()
    const rogue = new Clasp(wsUrl, { name: 'rogue', reconnect: false, connectionTimeout: 1500 })
    await expect(rogue.connect()).rejects.toBeTruthy()
    rogue.close()
  })
})

describe('room and identity claims', () => {
  it('a room code belongs to the first host secret that claims it', async () => {
    await hostToken()
    expect(
      (await post('/auth/token', { room: A, role: 'host', secret: 'someone-else-entirely-1' }))
        .status,
    ).toBe(409)
    expect(
      (await post('/auth/token', { room: A, role: 'host', secret: HOST_SECRET_A })).status,
    ).toBe(200)
  })

  it('no identities are issued for a room nobody hosts', async () => {
    expect((await post('/auth/token', { room: A, role: 'player', name: 'Robin' })).status).toBe(404)
    expect(
      (await post('/auth/token', { room: A, role: 'audience', id: `aud_${A}_x1` })).status,
    ).toBe(404)
  })

  it('rejects malformed requests', async () => {
    await hostToken()
    for (const body of [
      { room: 'abc', role: 'host', secret: HOST_SECRET_A },
      { room: A, role: 'admin' },
      { room: A, role: 'player', name: '' },
      { room: A, role: 'player', name: 'x'.repeat(41) },
      { room: A, role: 'audience', id: `aud_${B}_x1` },
      { room: A, role: 'host', secret: 'short' },
    ]) {
      expect((await post('/auth/token', body)).status, JSON.stringify(body)).toBe(400)
    }
    const res = await fetch(`${base}/auth/token`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: '{}',
    })
    expect(res.status).toBe(400)
  })

  it('prevents player impersonation while the name is held', async () => {
    await hostToken()
    const robin = await tokenFor({ room: A, role: 'player', name: 'Robin' })
    expect(robin.sub).toBe(playerId(A, 'Robin'))
    expect(robin.key).toBeTruthy()
    const live = await welcomed(robin.token)
    // Same name (any case / spacing) from another device: refused.
    expect((await post('/auth/token', { room: A, role: 'player', name: ' robin ' })).status).toBe(
      409,
    )
    expect(
      (
        await post('/auth/token', {
          room: A,
          role: 'player',
          name: 'Robin',
          key: 'wrong-key-wrong-key-123',
        })
      ).status,
    ).toBe(409)
    // The holder reconnects with its device key.
    expect(
      (await post('/auth/token', { room: A, role: 'player', name: 'Robin', key: robin.key }))
        .status,
    ).toBe(200)
    live.close()
  })

  it("hands an abandoned identity to a new device and kills the old holder's tokens", async () => {
    await hostToken()
    const first = await tokenFor({ room: A, role: 'player', name: 'Robin' })
    const old = await welcomed(first.token)
    old.close()
    await old.closed
    await wait(30)
    expect((await post('/auth/token', { room: A, role: 'player', name: 'Robin' })).status).toBe(409) // still inside the grace window
    clock += 301_000
    const second = await tokenFor({ room: A, role: 'player', name: 'Robin' })
    expect(second.key).not.toBe(first.key)
    // The previous holder's unexpired token and key no longer work.
    clock -= 301_000
    const stale = await connect(first.token)
    expect((await stale.closed).code).toBe(CLOSE.forbidden)
    clock += 301_000
    expect(
      (await post('/auth/token', { room: A, role: 'player', name: 'Robin', key: first.key }))
        .status,
    ).toBe(409)
  })
})

describe('cross-room isolation', () => {
  it("a new session never receives another room's state (the relay sends everything)", async () => {
    const hostB = await welcomed(await hostToken(B, HOST_SECRET_B))
    hostB.send({ type: 'SET', address: addr.phase(B), value: 'active' })
    hostB.send({ type: 'SET', address: addr.input(B, 0, playerId(B, 'Zed')), value: { pick: 1 } })
    const hostA = await welcomed(await hostToken())
    hostA.send({ type: 'SET', address: addr.phase(A), value: 'lobby' })
    await wait(80)
    expect(relay.state.has(addr.phase(B))).toBe(true)

    const p = await tokenFor({ room: A, role: 'player', name: 'Robin' })
    const c = await welcomed(p.token)
    await c.settle(100)
    const seen = allAddresses(c.messages)
    expect(seen).toContain(addr.phase(A))
    expect(seen.filter((a) => !a.startsWith(`/doot/${A}/`))).toEqual([])
    // Even the host of A never sees B.
    expect(allAddresses(hostA.messages).filter((a) => a.startsWith(`/doot/${B}/`))).toEqual([])
  })

  it('refuses subscriptions and reads outside the room', async () => {
    await hostToken()
    const p = await tokenFor({ room: A, role: 'player', name: 'Robin' })
    const c = await welcomed(p.token)
    for (const pattern of ['/doot/**', '/**', `/doot/${B}/**`, '/doot/*/phase']) {
      c.send({ type: 'SUBSCRIBE', id: 1, pattern })
      await c.waitFor((m) => m.type === 'ERROR' && m.address === pattern)
    }
    c.send({ type: 'GET', address: addr.phase(B) })
    await c.waitFor((m) => m.type === 'ERROR' && m.address === addr.phase(B))
    c.send({ type: 'SET', address: addr.input(B, 0, p.sub), value: 1 })
    await c.waitFor((m) => m.type === 'ERROR' && m.address === addr.input(B, 0, p.sub))
    expect(relay.writes.some((w) => w.address.startsWith(`/doot/${B}`))).toBe(false)
  })
})

describe('write permissions', () => {
  it('a player cannot modify game state, scores, answers or results', async () => {
    const host = await welcomed(await hostToken())
    host.send({ type: 'SET', address: addr.phase(A), value: 'lobby' })
    const p = await tokenFor({ room: A, role: 'player', name: 'Robin' })
    const c = await welcomed(p.token)
    await wait(50)
    const before = relay.writes.length
    const forbidden = [
      addr.phase(A),
      addr.config(A),
      addr.roundState(A),
      addr.roundAnswer(A, 0),
      addr.roundReveal(A, 0),
      addr.standings(A),
      addr.resultsSummary(A),
      addr.roster(A),
      addr.hostSession(A),
      addr.input(A, 0, playerId(A, 'Sam')),
      addr.playerProfile(A, playerId(A, 'Sam')),
      addr.extra(A, 'show'),
    ]
    for (const address of forbidden) {
      c.send({ type: 'SET', address, value: { name: 'ROGUE', score: 9999 } })
      await c.waitFor((m) => m.type === 'ERROR' && m.code === 301 && m.address === address)
    }
    c.send({ type: 'PUBLISH', address: addr.hostPing(A), signal: 'event', payload: null })
    await c.waitFor((m) => m.type === 'ERROR' && m.address === addr.hostPing(A))
    c.send({
      type: 'BUNDLE',
      messages: [
        { type: 'SET', address: addr.input(A, 0, p.sub), value: 1 },
        { type: 'SET', address: addr.phase(A), value: 'results' },
      ],
    })
    await c.waitFor((m) => m.type === 'ERROR' && m.address === addr.phase(A))
    await wait(80)
    const written = relay.writes.slice(before).map((w) => w.address)
    for (const address of forbidden) expect(written).not.toContain(address)
    expect(relay.state.get(addr.phase(A))).toBe('lobby')

    // Its own submission goes through.
    c.send({ type: 'SET', address: addr.input(A, 0, p.sub), value: { pick: 2 } })
    await wait(80)
    expect(relay.state.get(addr.input(A, 0, p.sub))).toEqual({ pick: 2 })
  })

  it('refuses locks, QUERY and HELLO re-auth from non-hosts', async () => {
    await hostToken()
    const p = await tokenFor({ room: A, role: 'player', name: 'Robin' })
    const c = await welcomed(p.token)
    c.send({ type: 'SET', address: addr.input(A, 0, p.sub), value: 1, lock: true })
    await c.waitFor((m) => m.type === 'ERROR' && m.message === 'locks are host-only')
    c.send({ type: 'QUERY', pattern: '/**' })
    await c.waitFor((m) => m.type === 'ERROR' && /QUERY/.test(m.message))
    c.send({ type: 'HELLO', version: 1, name: 'x', features: [], token: await hostToken() })
    await c.waitFor((m) => m.type === 'ERROR' && m.message === 'already authenticated')
    expect(c.messages.some((m) => m.type === 'RESULT')).toBe(false)
  })

  it('audience votes only as itself; a display cannot vote', async () => {
    await hostToken()
    const aud = await tokenFor({ room: A, role: 'audience', id: `aud_${A}_abc1` })
    const tv = await tokenFor({ room: A, role: 'display', id: `aud_${A}_tv01` })
    const a = await welcomed(aud.token)
    const t = await welcomed(tv.token)
    a.send({ type: 'SET', address: addr.audienceVote(A, 0, aud.sub), value: 1 })
    a.send({ type: 'SET', address: addr.audienceVote(A, 0, `aud_${A}_zzz9`), value: 1 })
    await a.waitFor(
      (m) => m.type === 'ERROR' && m.address === addr.audienceVote(A, 0, `aud_${A}_zzz9`),
    )
    t.send({ type: 'SET', address: addr.audienceVote(A, 0, tv.sub), value: 1 })
    await t.waitFor(isError(301))
    await wait(80)
    expect(relay.writes.map((w) => w.address)).toEqual([addr.audienceVote(A, 0, aud.sub)])
  })
})

describe('read permissions', () => {
  it("players never receive another player's answers or the host claim secret", async () => {
    const host = await welcomed(await hostToken())
    host.send({ type: 'SUBSCRIBE', id: 1, pattern: `/doot/${A}/**` })
    host.send({
      type: 'SET',
      address: addr.hostSession(A),
      value: { token: HOST_SECRET_A, at: 1 },
    })
    const robin = await tokenFor({ room: A, role: 'player', name: 'Robin' })
    const sam = await tokenFor({ room: A, role: 'player', name: 'Sam' })
    const r = await welcomed(robin.token)
    const s = await welcomed(sam.token)
    r.send({ type: 'SUBSCRIBE', id: 1, pattern: `/doot/${A}/**` })
    s.send({ type: 'SET', address: addr.input(A, 0, sam.sub), value: { pick: 3 } })
    s.send({ type: 'SET', address: addr.extra(A, `ans/0/${sam.sub}`), value: { choice: 1 } })
    await host.waitFor((m) => m.type === 'SET' && m.address === addr.extra(A, `ans/0/${sam.sub}`))
    await r.settle(100)
    const seen = allAddresses(r.messages)
    expect(seen).not.toContain(addr.input(A, 0, sam.sub))
    expect(seen).not.toContain(addr.extra(A, `ans/0/${sam.sub}`))
    expect(seen).not.toContain(addr.hostSession(A))
    expect(JSON.stringify(r.messages)).not.toContain(HOST_SECRET_A)
  })
})

describe('revocation', () => {
  it('kicking a player closes its socket and blocks it until restored', async () => {
    await hostToken()
    const p = await tokenFor({ room: A, role: 'player', name: 'Robin' })
    const c = await welcomed(p.token)
    expect(
      (await post('/auth/revoke', { room: A, secret: 'not-the-host-secret-x', sub: p.sub })).status,
    ).toBe(403)
    expect(
      (await post('/auth/revoke', { room: A, secret: HOST_SECRET_A, sub: p.sub })).status,
    ).toBe(200)
    expect((await c.closed).code).toBe(CLOSE.forbidden)
    expect(
      (await post('/auth/token', { room: A, role: 'player', name: 'Robin', key: p.key })).status,
    ).toBe(403)
    const again = await connect(p.token) // unexpired, but revoked
    expect((await again.closed).code).toBe(CLOSE.forbidden)
    expect(
      (await post('/auth/revoke', { room: A, secret: HOST_SECRET_A, sub: p.sub, restore: true }))
        .status,
    ).toBe(200)
    expect(
      (await post('/auth/token', { room: A, role: 'player', name: 'Robin', key: p.key })).status,
    ).toBe(200)
  })

  it('closing a room ends every session in it', async () => {
    const host = await welcomed(await hostToken())
    const p = await tokenFor({ room: A, role: 'player', name: 'Robin' })
    const c = await welcomed(p.token)
    expect((await post('/auth/close', { room: A, secret: HOST_SECRET_A })).status).toBe(200)
    expect((await c.closed).code).toBe(CLOSE.forbidden)
    expect((await host.closed).code).toBe(CLOSE.forbidden)
    expect(
      (await post('/auth/token', { room: A, role: 'player', name: 'Robin', key: p.key })).status,
    ).toBe(404)
  })
})

describe('rate limits', () => {
  it('limits token requests per client address', async () => {
    await gw.close()
    await relay.close()
    await boot({ issueBurst: 3, issueRate: 0.001 })
    const statuses = []
    for (let i = 0; i < 5; i++)
      statuses.push(
        (await post('/auth/token', { room: A, role: 'host', secret: HOST_SECRET_A })).status,
      )
    expect(statuses).toEqual([200, 200, 200, 429, 429])
  })

  it('limits message rate per connection and drops floods', async () => {
    await gw.close()
    await relay.close()
    await boot({ msgRate: 0.001, msgBurst: 5, maxViolations: 10 })
    await hostToken()
    const p = await tokenFor({ room: A, role: 'player', name: 'Robin' })
    const c = await welcomed(p.token)
    for (let i = 0; i < 40; i++)
      c.send({ type: 'SET', address: addr.playerProfile(A, p.sub), value: i })
    expect((await c.closed).code).toBe(CLOSE.rate)
    expect(relay.writes.length).toBeLessThanOrEqual(5)
  })

  it('caps open connections per client address', async () => {
    await gw.close()
    await relay.close()
    await boot({ maxConnectionsPerIp: 2 })
    clients.push(await rawClient(wsUrl, undefined, false))
    clients.push(await rawClient(wsUrl, undefined, false))
    await expect(rawClient(wsUrl, undefined, false)).rejects.toThrow(/429/)
  })
})

describe('resource exhaustion (review hardening)', () => {
  it('limits how many NEW room codes one address can claim', async () => {
    await gw.close()
    await relay.close()
    await boot({ newRoomRate: 0.0001, newRoomBurst: 2 })
    const claim = (room: string) =>
      post('/auth/token', { room, role: 'host', secret: `secret-for-${room}-000` })
    expect((await claim('ABCD')).status).toBe(200)
    expect((await claim('WXYZ')).status).toBe(200)
    expect((await claim('QRST')).status).toBe(429)
    // Re-presenting a room you already hold is not a new claim.
    expect((await claim('ABCD')).status).toBe(200)
  })

  it('caps sockets that have not authenticated, without counting them against rooms', async () => {
    await gw.close()
    await relay.close()
    await boot({ maxUnauthenticated: 2, maxConnections: 2 })
    clients.push(await rawClient(wsUrl, undefined, false))
    clients.push(await rawClient(wsUrl, undefined, false))
    await expect(rawClient(wsUrl, undefined, false)).rejects.toThrow(/429/)
    // Tokenless sockets are dropped quickly, freeing the slots.
    await gw.close()
    await relay.close()
    await boot({ helloTimeoutMs: 50 })
    const idle = await rawClient(wsUrl, undefined, false)
    clients.push(idle)
    expect((await idle.closed).code).toBe(CLOSE.unauthorized)
  })

  it('caps authenticated connections overall, keeping a reserve for hosts', async () => {
    await gw.close()
    await relay.close()
    await boot({ maxConnections: 2, hostReserve: 1 })
    await hostToken()
    await welcomed((await tokenFor({ room: A, role: 'player', name: 'One' })).token)
    await welcomed((await tokenFor({ room: A, role: 'player', name: 'Two' })).token)
    const p3 = await connect((await tokenFor({ room: A, role: 'player', name: 'Three' })).token)
    expect((await p3.closed).code).toBe(CLOSE.rate)
    await welcomed(await hostToken())
  })

  it('a room cannot be filled against its host or players', async () => {
    await gw.close()
    await relay.close()
    await boot({ maxConnectionsPerRoom: 3, maxViewerConnectionsPerRoom: 2, maxConnectionsPerSubject: 2 })
    await hostToken()
    // One spectator identity cannot open more than its per-identity share...
    const aud = await tokenFor({ room: A, role: 'audience', id: `aud_${A}_flood1` })
    await welcomed(aud.token)
    await welcomed(aud.token)
    const third = await connect(aud.token)
    expect((await third.closed).code).toBe(CLOSE.rate)
    // ...and spectators together cannot take more than the viewer share.
    const aud2 = await tokenFor({ room: A, role: 'audience', id: `aud_${A}_flood2` })
    const x = await connect(aud2.token)
    expect((await x.closed).code).toBe(CLOSE.rate)
    // Players still get in, and the host is never counted against the room.
    const one = await welcomed((await tokenFor({ room: A, role: 'player', name: 'One' })).token)
    const two = await tokenFor({ room: A, role: 'player', name: 'Two' })
    const p2 = await connect(two.token)
    expect((await p2.closed).code).toBe(CLOSE.rate) // room now full (2 viewers + 1 player)
    const h = await welcomed(await hostToken())
    // Another room is unaffected; a slot frees up when someone leaves.
    await welcomed(await hostToken(B, HOST_SECRET_B))
    one.close()
    await one.closed
    await wait(20)
    await welcomed((await tokenFor({ room: A, role: 'player', name: 'Two', key: two.key })).token)
    h.close()
  })

  it('one address cannot fill a room with made-up players or hoard host slots', async () => {
    await gw.close()
    await relay.close()
    await boot({ maxConnectionsPerIpPerRoom: 2, maxHostConnectionsPerIp: 2 })
    const h = await welcomed(await hostToken())
    await welcomed((await tokenFor({ room: A, role: 'player', name: 'Fake1' })).token)
    await welcomed((await tokenFor({ room: A, role: 'player', name: 'Fake2' })).token)
    const fourth = await connect((await tokenFor({ room: A, role: 'player', name: 'Fake3' })).token)
    expect((await fourth.closed).code).toBe(CLOSE.rate)
    // ...but the host on that same address is never locked out of its room.
    await welcomed(await hostToken())
    // Host connections across made-up rooms are capped per address too.
    h.close()
    await h.closed
    await wait(20)
    await welcomed(await hostToken(B, HOST_SECRET_B))
    const third = await connect(
      (await tokenFor({ room: 'QRST', role: 'host', secret: 'secret-for-QRST-000' })).token,
    )
    expect((await third.closed).code).toBe(CLOSE.rate)
  })

  it('caps spectator identities per room, leaving room for players', async () => {
    await gw.close()
    await relay.close()
    await boot({ registry: { maxViewersPerRoom: 2 } })
    await hostToken()
    expect((await post('/auth/token', { room: A, role: 'audience', id: `aud_${A}_a1` })).status).toBe(200)
    expect((await post('/auth/token', { room: A, role: 'display', id: `aud_${A}_a2` })).status).toBe(200)
    expect((await post('/auth/token', { room: A, role: 'audience', id: `aud_${A}_a3` })).status).toBe(503)
    expect((await post('/auth/token', { room: A, role: 'player', name: 'Robin' })).status).toBe(200)
  })

  it('forgets identities and rooms that were minted but never used', async () => {
    await hostToken(B, HOST_SECRET_B) // claimed, host never connects
    const h = await welcomed(await hostToken())
    await tokenFor({ room: A, role: 'audience', id: `aud_${A}_ghost1` })
    const used = await tokenFor({ room: A, role: 'audience', id: `aud_${A}_real01` })
    const u = await welcomed(used.token)
    clock += 11 * 60_000
    await wait(60)
    expect(gw.registry.hasRoom(B)).toBe(false)
    expect(gw.registry.hasRoom(A)).toBe(true)
    // The unused id is free again for anyone; the used one is still bound to its device.
    expect((await post('/auth/token', { room: A, role: 'audience', id: `aud_${A}_ghost1` })).status).toBe(200)
    expect((await post('/auth/token', { room: A, role: 'audience', id: `aud_${A}_real01` })).status).toBe(409)
    u.close()
    h.close()
  })

  it('groups IPv6 clients by /64 and normalises mapped IPv4', () => {
    expect(ipKey('2001:db8:1:2:aaaa::1')).toBe(ipKey('2001:db8:1:2:ffff:1:2:3'))
    expect(ipKey('2001:db8:1:2::1')).not.toBe(ipKey('2001:db8:1:3::1'))
    expect(ipKey('::ffff:10.0.0.7')).toBe('10.0.0.7')
    expect(ipKey('192.168.1.5')).toBe('192.168.1.5')
  })
})

describe('frame strictness (review hardening)', () => {
  const set = Buffer.from(encode({ type: 'SET', address: addr.phase(A), value: 1 }))

  it('accepts exactly one binary-encoded frame', () => {
    expect(strictDecode(set)?.type).toBe('SET')
  })

  it('refuses trailing bytes and legacy msgpack payloads', () => {
    expect(strictDecode(Buffer.concat([set, Buffer.from([0])]))).toBeNull()
    // Same header, msgpack map payload ({}) instead of the binary encoding.
    const mp = Buffer.from([0x53, set[1] ?? 0, 0x00, 0x01, 0x80])
    expect(strictDecode(mp)).toBeNull()
  })

  it('closes a connection that sends a frame with trailing bytes', async () => {
    await hostToken()
    const p = await tokenFor({ room: A, role: 'player', name: 'Robin' })
    const c = await welcomed(p.token)
    const frame = Buffer.from(
      encode({ type: 'SET', address: addr.playerProfile(A, p.sub), value: { name: 'Robin' } }),
    )
    c.ws.send(Buffer.concat([frame, Buffer.from([1, 2, 3])]))
    expect((await c.closed).code).toBe(CLOSE.badRequest)
  })
})
