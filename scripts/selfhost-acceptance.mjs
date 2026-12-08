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
 *  4. Unauthenticated relay access: a bare CLASP client with no token subscribes to
 *     another room, reads its state, and writes into it. This documents the
 *     relay's lack of auth; it is EXPECTED to succeed, and the report says so.
 *  5. Answer secrecy on the wire: the rogue client records whether any round's
 *     answer key appeared before the host revealed it.
 *
 *   BASE_URL=http://games.test RELAY_URL=ws://games.test/clasp node scripts/selfhost-acceptance.mjs
 */
import { Clasp } from '@clasp-to/core'
import { chromium } from 'playwright'

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const RELAY = process.env.RELAY_URL || 'ws://localhost:7330'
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
const rogue = new Clasp(RELAY, { name: 'rogue-no-auth', reconnect: false })
let manipulation = null
try {
  await rogue.connect()
  check(true, 'unauthenticated CLASP client connected to the self-hosted relay (no token)')

  // 1+2. Two rooms, 12 phones.
  const A = await openRoom(browser)
  const B = await openRoom(browser)
  check(A.code !== B.code, `two concurrent rooms with distinct codes (${A.code}, ${B.code})`)

  // 4+5. Rogue subscribes to room A before play starts.
  const seen = new Map()
  rogue.on(`/doot/${A.code}/**`, (value, address) => seen.set(address, value))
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

  let leakedEarly = 0
  const rounds = await playToResults(A.host, phonesA, async (round) => {
    await sleep(800)
    const key = `/doot/${A.code}/round/${round}/answer`
    if (seen.has(key)) leakedEarly++
  })
  check(rounds >= 1, `room A played ${rounds} round(s) to final results with ${PER_ROOM} phones`)
  check(leakedEarly === 0, 'no round answer key was on the relay before its reveal (rogue reader)')
  await A.host.waitForSelector('text=/That is a wrap|wins|results are in|results/i', { timeout: T })
  await Promise.all(phonesA.map((p) => p.waitForSelector('text=/That is a wrap|results|wins|Answers are up/i', { timeout: T })))
  check(true, 'results rendered on room A host and all room A phones')

  const bBody = await B.host.textContent('body')
  check(/Start game/.test(bBody), 'room B is still in its lobby while room A finished (independent sessions)')
  const bPhone = await phonesB[0].textContent('body')
  check(!/That is a wrap|results are in|wins/i.test(bPhone), 'room B phones did not receive room A results')

  const rogueAddrs = [...seen.keys()]
  check(rogueAddrs.length > 0, `KNOWN LIMITATION: rogue client read ${rogueAddrs.length} room A addresses without auth`)
  const rogueInputs = rogueAddrs.filter((a) => /\/input\/\d+\/p_/.test(a))
  check(rogueInputs.length > 0, `KNOWN LIMITATION: rogue client read ${rogueInputs.length} individual player inputs in room A`)

  // Manipulation attempt against room B (still in its lobby): forge the host-owned
  // results + phase. Phones trust whatever the relay holds at those addresses.
  const ttl = { ttl: 600, absolute: true }
  rogue.set(`/doot/${B.code}/results/summary`, {
    headline: 'FORGED BY ROGUE',
    leaderboard: [{ id: 'p_rogue', name: 'ROGUE', score: 9999 }],
  }, ttl)
  rogue.set(`/doot/${B.code}/phase`, 'results', ttl)
  await sleep(3000)
  const forgedOnPhone = /FORGED BY ROGUE|ROGUE/.test(await phonesB[0].textContent('body'))
  const forgedOnHost = /FORGED BY ROGUE/.test(await B.host.textContent('body'))
  console.log(
    `  ${forgedOnPhone ? '!' : '✓'} forged results/phase written by an unauthenticated client ${forgedOnPhone ? 'WERE' : 'were NOT'} shown on room B phones`,
  )
  console.log(`  ${forgedOnHost ? '!' : '✓'} room B host screen ${forgedOnHost ? 'WAS' : 'was not'} affected (host is the single writer and ignores its own addresses)`)
  manipulation = { forgedOnPhone, forgedOnHost }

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
  rogue.close?.()
  await browser.close()
}
if (manipulation) console.log(`\nMANIPULATION ${JSON.stringify(manipulation)}`)
console.log(failures ? `\nFAIL (${failures})` : '\nPASS')
process.exit(failures ? 1 : 0)
