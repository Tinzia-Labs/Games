/**
 * Self-host acceptance probe (Games by Tinzia-Labs). Complements the upstream
 * smokes with checks they do not make:
 *
 *  1. Two concurrent rooms, 6 phones each (12 players), driven to final results
 *     independently: room A finishes while room B is still in its lobby.
 *  2. Session isolation in the app: each phone only ever sees its own room's code
 *     and players.
 *  3. Network audit: every WebSocket goes to RELAY_URL (never the public relay),
 *     and every other external host the pages touched is listed.
 *  4. Relay authorization (through the gateway, apps/relay-gateway):
 *     - a bare CLASP client with no token is refused;
 *     - a legitimate spectator of room A never sees room B, other players' inputs,
 *       or the host's claim secret;
 *     - a token-holding player ("Mallory") in room B cannot forge results/phase,
 *       write another player's input, impersonate a live player's name, or touch
 *       room A; none of it reaches room B's phones;
 *     - the host's kick revokes Mallory's identity and closes her live socket;
 *     - the token endpoint rate-limits a flood.
 *  5. Answer secrecy on the wire: the spectator records whether any round's answer
 *     key appeared before the host revealed it.
 *
 *   BASE_URL=http://games.test RELAY_URL=ws://games.test/clasp node scripts/selfhost-acceptance.mjs
 */
import { Clasp } from '@clasp-to/core'
import { chromium } from 'playwright'

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const RELAY = process.env.RELAY_URL || 'ws://localhost:7330'
// The gateway serves tokens at the same path as the WebSocket: ws://h/clasp -> http://h/clasp.
const GATE = RELAY.replace(/^ws/, 'http').replace(/\/$/, '')
async function issue(body) {
  const res = await fetch(`${GATE}/auth/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: await res.json().catch(() => ({})) }
}
async function gateway(path, body) {
  const res = await fetch(`${GATE}/auth/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE },
    body: JSON.stringify(body),
  })
  return res.status
}
/** Connect a stock @clasp-to/core client; resolves to null if the relay refuses it. */
async function claspWith(token, name) {
  const c = new Clasp(RELAY, { name, reconnect: false, connectionTimeout: 4000, ...(token ? { token } : {}) })
  const closed = new Promise((r) => c.onDisconnect?.(() => r(true)))
  try {
    await c.connect()
    return Object.assign(c, { closedPromise: closed })
  } catch {
    try {
      c.close()
    } catch {}
    return null
  }
}
const PER_ROOM = Number(process.env.PHONES_PER_ROOM) || 6
const T = 60000
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let failures = 0
const check = (cond, msg) => {
  console.log(`  ${cond ? '✓' : '✗'} ${msg}`)
  if (!cond) failures++
}

const wsUrls = new Set()
const hosts = new Set()
function watch(page) {
  page.on('websocket', (ws) => wsUrls.add(ws.url()))
  page.on('request', (req) => {
    try {
      hosts.add(new URL(req.url()).host)
    } catch {
      /* data: urls */
    }
  })
}

async function newPage(browser) {
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  watch(page)
  return page
}

async function openRoom(browser) {
  const host = await newPage(browser)
  await host.goto(`${BASE}/host/votebox`)
  await host.waitForSelector('.code', { timeout: T })
  const code = (await host.textContent('.code')).trim()
  return { host, code }
}

async function join(browser, code, name) {
  const p = await newPage(browser)
  await p.goto(`${BASE}/play/${code}`)
  await p.waitForSelector('input[placeholder="e.g. Robin"]', { timeout: T })
  await p.fill('input[placeholder="e.g. Robin"]', name)
  await p.click('button:has-text("Join game")')
  await p.waitForSelector('text=You are in', { timeout: T })
  return p
}

async function openVoting(host) {
  await host.waitForSelector('button:has-text("Open voting"), button:has-text("Lock voting")', { timeout: T })
  if (await host.locator('button:has-text("Open voting")').count()) await host.click('button:has-text("Open voting")')
}

/** Every phone answers the current round (first option, or a rating), then locks in. */
async function answerAll(phones) {
  await Promise.all(
    phones.map(async (p) => {
      await p.waitForSelector('.opt, .rate-cat, input[type="range"], button:has-text("Lock it in")', { timeout: T })
      if (await p.locator('.opt').count()) await p.locator('.opt').first().click()
      else if (await p.locator('.rate-cat').count()) {
        // Rating rounds: pick a score on every category strip (1-10 dots).
        const cats = p.locator('.rate-cat')
        const n = await cats.count()
        for (let c = 0; c < n; c++) await cats.nth(c).locator('.rdot').nth(6).click()
      } else if (await p.locator('input[type="range"]').count()) {
        // Rating rounds keep "Lock it in" disabled until the slider has been touched.
        const r = p.locator('input[type="range"]').first()
        await r.focus()
        await r.press('ArrowRight')
        await r.press('ArrowRight')
      }
      await p.click('button:has-text("Lock it in")')
      await p.waitForSelector('text=Locked in', { timeout: T })
    }),
  )
}

/** The host auto-locks a round once every expected player has answered, so the
 *  "Lock voting" button may vanish on its own; click it only if it is still there. */
async function lockIfNeeded(host) {
  await host.waitForSelector('button:has-text("Reveal"), button:has-text("Lock voting")', { timeout: T })
  if (!(await host.locator('button:has-text("Reveal")').count())) {
    await host.click('button:has-text("Lock voting")', { timeout: 5000 }).catch(() => {})
  }
  await host.waitForSelector('button:has-text("Reveal")', { timeout: T })
}

async function playToResults(host, phones, onBeforeReveal) {
  await host.waitForSelector('button:has-text("Start game")', { timeout: T })
  await host.click('button:has-text("Start game")')
  for (let round = 0; round < 20; round++) {
    await openVoting(host)
    await answerAll(phones)
    await lockIfNeeded(host)
    if (onBeforeReveal) await onBeforeReveal(round)
    await host.click('button:has-text("Reveal")')
    await host.waitForSelector('button:has-text("Next round"), button:has-text("Final results")', { timeout: T })
    if (await host.locator('button:has-text("Final results")').count()) {
      await host.click('button:has-text("Final results")')
      return round + 1
    }
    await host.click('button:has-text("Next round")')
  }
  throw new Error('game never reached final results')
}

console.log(`Self-host acceptance probe: ${BASE} relay=${RELAY} phones=${PER_ROOM}x2`)
const browser = await chromium.launch()
const sockets = []
let manipulation = null
try {
  // 4a. No token, no relay.
  const rogue = await claspWith(undefined, 'rogue-no-auth')
  if (rogue) sockets.push(rogue)
  check(rogue === null, 'a CLASP client without a session token is refused by the relay gateway')

  // 1+2. Two rooms, 12 phones.
  const A = await openRoom(browser)
  const B = await openRoom(browser)
  check(A.code !== B.code, `two concurrent rooms with distinct codes (${A.code}, ${B.code})`)

  // 4b+5. A legitimate spectator of room A watches everything it is allowed to see.
  const specA = await issue({ room: A.code, role: 'audience', id: `aud_${A.code}_accept1` })
  check(specA.status === 200, `spectator token issued for room ${A.code} (${specA.status})`)
  const spectator = await claspWith(specA.body.token, 'acceptance-spectator')
  check(!!spectator, 'spectator connected with its room-scoped token')
  if (spectator) sockets.push(spectator)
  const seen = new Map()
  const outside = new Set()
  spectator?.on(`/doot/${A.code}/**`, (value, address) => seen.set(address, value))
  // A wildcard across rooms is refused by the gateway: nothing arrives through it.
  spectator?.on('/doot/**', (_v, address) => {
    if (!address.startsWith(`/doot/${A.code}/`)) outside.add(address)
  })
  await sleep(1500)

  const phonesA = []
  const phonesB = []
  for (let i = 0; i < PER_ROOM; i++) {
    phonesA.push(await join(browser, A.code, `A${i + 1}`))
    phonesB.push(await join(browser, B.code, `B${i + 1}`))
  }
  check(true, `${phonesA.length + phonesB.length} phones joined across both rooms`)

  const rosterA = await A.host.textContent('body')
  const rosterB = await B.host.textContent('body')
  check(
    phonesA.every((_, i) => rosterA.includes(`A${i + 1}`)) && !/\bB[1-9]\b/.test(rosterA),
    'room A host shows only room A players',
  )
  check(
    phonesB.every((_, i) => rosterB.includes(`B${i + 1}`)) && !/\bA[1-9]\b/.test(rosterB),
    'room B host shows only room B players',
  )

  // 4c. Impersonation: a second device asking for a live player's name is refused.
  const imp = await issue({ room: B.code, role: 'player', name: 'B1' })
  check(imp.status === 409, `another device cannot claim live player name "B1" (${imp.status})`)

  // 4d. An insider: Mallory holds a genuine player token for room B.
  const mal = await issue({ room: B.code, role: 'player', name: 'Mallory' })
  check(mal.status === 200, `insider player token issued for room ${B.code}`)
  const mallory = await claspWith(mal.body.token, 'acceptance-mallory')
  if (mallory) sockets.push(mallory)
  check(!!mallory, 'insider connected as a normal player')
  const malSeen = new Map()
  mallory?.on(`/doot/${B.code}/**`, (v, a) => malSeen.set(a, v))

  let leakedEarly = 0
  const rounds = await playToResults(A.host, phonesA, async (round) => {
    await sleep(800)
    const key = `/doot/${A.code}/round/${round}/answer`
    if (seen.has(key)) leakedEarly++
  })
  check(rounds >= 1, `room A played ${rounds} round(s) to final results with ${PER_ROOM} phones`)
  check(leakedEarly === 0, 'no round answer key reached a spectator before its reveal')
  await A.host.waitForSelector('text=/That is a wrap|wins|results are in|results/i', { timeout: T })
  await Promise.all(phonesA.map((p) => p.waitForSelector('text=/That is a wrap|results|wins|Answers are up/i', { timeout: T })))
  check(true, 'results rendered on room A host and all room A phones')

  const bBody = await B.host.textContent('body')
  check(/Start game/.test(bBody), 'room B is still in its lobby while room A finished (independent sessions)')
  const bPhone = await phonesB[0].textContent('body')
  check(!/That is a wrap|results are in|wins/i.test(bPhone), 'room B phones did not receive room A results')

  const specAddrs = [...seen.keys()]
  check(specAddrs.length > 0, `spectator received room A's shared state (${specAddrs.length} addresses)`)
  check(specAddrs.filter((a) => /\/input\/\d+\/p_/.test(a)).length === 0, "spectator never received any player's individual inputs")
  check(!specAddrs.some((a) => a.endsWith('/host/session')), "spectator never received the host's claim secret")
  check(outside.size === 0, `spectator received nothing from any other room (${outside.size})`)

  // 4d (cont). Mallory tries to forge host-owned state, another player's input, and
  // a write into room A. The gateway refuses every frame; phones must show nothing.
  const ttl = { ttl: 600, absolute: true }
  const victim = [...malSeen.keys()].map((a) => a.match(/\/player\/(p_[a-z0-9]+)\/profile$/)?.[1]).find((p) => p && p !== mal.body.sub)
  mallory?.set(`/doot/${B.code}/results/summary`, { headline: 'FORGED BY ROGUE', leaderboard: [{ id: 'p_rogue', name: 'ROGUE', score: 9999 }] }, ttl)
  mallory?.set(`/doot/${B.code}/phase`, 'results', ttl)
  mallory?.set(`/doot/${B.code}/standings`, { rows: [{ id: mal.body.sub, name: 'ROGUE', score: 9999 }] }, ttl)
  if (victim) mallory?.set(`/doot/${B.code}/input/0/${victim}`, { forged: true }, ttl)
  mallory?.set(`/doot/${A.code}/phase`, 'lobby', ttl)
  await sleep(3000)
  const forgedOnPhone = /FORGED BY ROGUE|ROGUE/.test(await phonesB[0].textContent('body'))
  const forgedOnHost = /FORGED BY ROGUE|ROGUE/.test(await B.host.textContent('body'))
  check(!forgedOnPhone, 'forged results/phase/standings from an insider were NOT shown on room B phones')
  check(!forgedOnHost, 'room B host screen was not affected')
  check(!!victim, `insider could see room B's roster (target for impersonation: ${victim ?? 'none'})`)
  check(/That is a wrap|wins|results/i.test(await phonesA[0].textContent('body')), 'room A phones still show their results (a room B token cannot reset room A)')
  manipulation = { forgedOnPhone, forgedOnHost }

  // 4e. Revocation: the host's secret lives in its tab; a kick revokes server-side.
  const hostSecret = await B.host.evaluate((code) => {
    const store = JSON.parse(sessionStorage.getItem('doot-host-rooms') || '{}')
    return Object.values(store).find((e) => e && e.room === code)?.token ?? null
  }, B.code)
  check(!!hostSecret, 'room B host tab holds its per-instance secret')
  const revoked = await gateway('revoke', { room: B.code, secret: hostSecret, sub: mal.body.sub })
  const dropped = mallory ? await Promise.race([mallory.closedPromise, sleep(6000).then(() => false)]) : false
  check(revoked === 200 && dropped === true, `revoking the insider closed her live connection (${revoked})`)
  const again = await issue({ room: B.code, role: 'player', name: 'Mallory', key: mal.body.key })
  check(again.status === 403, `a revoked identity cannot get a new token (${again.status})`)
  const wrongHost = await gateway('revoke', { room: B.code, secret: 'not-the-host-secret-000', sub: 'p_x' })
  check(wrongHost === 403, `only the room's host can revoke (${wrongHost})`)
  // Audio delivery: the bundled crowd samples are served with an audio MIME type and
  // byte ranges (needed for seeking/streaming), and decode through Web Audio in the
  // browser (the path Open Mic / Circuit Cypher use for sound effects).
  for (const f of ['applause.mp3', 'laugh.mp3', 'cc-cheer.mp3']) {
    const head = await fetch(`${BASE}/audio/${f}`, { method: 'HEAD' })
    const range = await fetch(`${BASE}/audio/${f}`, { headers: { Range: 'bytes=0-1023' } })
    check(
      head.ok && /audio\/mpeg/.test(head.headers.get('content-type') || '') && range.status === 206,
      `/audio/${f}: ${head.status} ${head.headers.get('content-type')}, range -> ${range.status}`,
    )
  }
  const decoded = await A.host.evaluate(async () => {
    const ctx = new AudioContext()
    const buf = await ctx.decodeAudioData(await (await fetch('/audio/applause.mp3')).arrayBuffer())
    return { seconds: buf.duration, channels: buf.numberOfChannels }
  })
  check(decoded.seconds > 0.5, `applause.mp3 decoded in-browser via Web Audio (${decoded.seconds.toFixed(1)}s, ${decoded.channels}ch)`)

  // 3. Network audit.
  const ws = [...wsUrls]
  const relayHost = new URL(RELAY).host
  check(ws.length > 0 && ws.every((u) => new URL(u).host === relayHost), `all ${ws.length} WebSocket(s) went to ${relayHost}`)
  check(!ws.some((u) => u.includes('relay.clasp.to')), 'no WebSocket to the public relay')

  // 4f. Rate limit: a flood of token requests from one address is throttled. Runs
  // last so the limiter does not slow the browser phones above.
  const statuses = await Promise.all(Array.from({ length: 60 }, () => issue({ room: B.code, role: 'audience', id: `aud_${B.code}_flood` }).then((r) => r.status)))
  check(statuses.includes(429), `token endpoint rate-limited a flood (${statuses.filter((x) => x === 429).length}/60 refused)`)
  const baseHost = new URL(BASE).host
  console.log(`  external hosts requested by pages: ${[...hosts].filter((h) => h !== baseHost).join(', ') || '(none)'}`)
} catch (e) {
  failures++
  console.log(`  ✗ ${String(e.message).split('\n')[0]}`)
  console.log(String(e.stack).split('\n').filter((l) => l.includes('selfhost-acceptance')).slice(0, 3).join('\n'))
  for (const pg of browser.contexts().slice(0, 3).flatMap((c) => c.pages())) {
    const t = await pg.textContent('body').catch(() => '')
    console.log(`  [${pg.url()}] ${String(t).replace(/\s+/g, ' ').slice(0, 240)}`)
  }
} finally {
  for (const c of sockets) {
    try {
      c.close()
    } catch {}
  }
  await browser.close()
}
if (manipulation) console.log(`\nMANIPULATION ${JSON.stringify(manipulation)}`)
console.log(failures ? `\nFAIL (${failures})` : '\nPASS')
process.exit(failures ? 1 : 0)
