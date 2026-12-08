/**
 * Browser smoke: Mack Studio, lobby setup, two phones, answer lock/reveal,
 * S'Mack rescue, Mack Madness and final results.
 * Run: pnpm dev, then node scripts/smack-attack-smoke.mjs
 */
import { chromium } from 'playwright'

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const failures = []
const errors = []
const ok = (message) => console.log(`  ✓ ${message}`)
const fail = (message) => { failures.push(message); console.log(`  ✗ ${message}`) }
function watch(page, name) {
  page.on('console', (message) => {
    if (message.type() === 'error' && !/favicon|autoplay|not allowed to start|AudioContext|baseURL/i.test(message.text())) errors.push(`[${name}] ${message.text()}`)
  })
  page.on('pageerror', (error) => errors.push(`[${name}] ${error.message}`))
}
async function join(page, name) {
  await page.waitForSelector('input[placeholder="e.g. Robin"]', { timeout: 60000 })
  await page.fill('input[placeholder="e.g. Robin"]', name)
  await page.click('button:has-text("Join game")')
  await page.waitForSelector('text=You’re in', { timeout: 60000 }).catch(async () => {
    const reconnect = page.locator('button:has-text("reconnect")')
    if (await reconnect.count()) await reconnect.click()
    await page.waitForTimeout(500)
  })
}

const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) })
try {
  const host = await (await browser.newContext({ viewport: { width: 1440, height: 960 } })).newPage()
  watch(host, 'host')
  await host.goto(`${BASE}/host/smack-attack?mackStudio=1`)
  await host.waitForSelector('text=Mack Studio', { timeout: 60000 })
  await host.locator('button:has-text("Mack Madness")').click()
  await host.waitForTimeout(350)
  ok('development Mack Studio previews cues without a multiplayer room')
  await host.goto(`${BASE}/host/smack-attack`)
  await host.waitForSelector('.big-code', { timeout: 60000 })
  const code = (await host.locator('.big-code').textContent()).trim()
  const p1 = await (await browser.newContext({ viewport: { width: 390, height: 820 } })).newPage()
  const p2 = await (await browser.newContext({ viewport: { width: 390, height: 820 } })).newPage()
  watch(p1, 'player-one'); watch(p2, 'player-two')
  await p1.goto(`${BASE}/play/${code}`); await join(p1, 'MackTestOne')
  await p2.goto(`${BASE}/play/${code}`); await join(p2, 'MackTestTwo')
  await host.waitForSelector('text=2 checked in', { timeout: 30000 })
  const selects = host.locator('.settings select')
  await selects.nth(0).selectOption('5')
  await selects.nth(3).selectOption('30')
  await selects.nth(4).selectOption('off')
  await selects.nth(6).selectOption('30')
  if (await selects.nth(4).inputValue() !== 'off') throw new Error('MackBack setting did not stay off')
  await host.evaluate(() => {
    window.__mackTransitions = []
    const record = () => {
      const stage = document.querySelector('.stage')
      const round = document.querySelector('.round')?.textContent?.trim()
      const phase = [...(stage?.classList || [])].find((name) => name.startsWith('phase-'))
      const title = document.querySelector('.question-number')?.textContent?.trim()
      const line = `${phase || ''} ${round || ''} ${title || ''}`.trim()
      if (line && window.__mackTransitions.at(-1) !== line) window.__mackTransitions.push(line)
    }
    new MutationObserver(record).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })
    record()
  })
  await host.locator('.toggles input[type=checkbox]').first().uncheck().catch(() => {})
  await host.click('button:has-text("Start the show")')
  await host.waitForSelector('.question-panel', { timeout: 60000 })
  ok(`host and two phones started room ${code}`)

  for (let i = 0; i < 5; i++) {
    if (await host.locator('.phase-finale').count()) break
    const roundBefore = (await host.locator('.round').textContent().catch(() => ''))?.trim() || ''
    console.log(`• trivia item ${i + 1} · ${roundBefore || 'no round badge'}`)
    try { await Promise.all([p1.waitForSelector('.options button', { timeout: 12000 }), p2.waitForSelector('.options button', { timeout: 12000 })]) }
    catch (error) { console.log(`  host now shows: ${(await host.locator('.spotlight').innerText().catch(() => '')).slice(0, 220)}`); throw error }
    if (i === 0) {
      await p1.locator('.smack select').selectOption({ label: 'MackTestTwo' })
      await p1.click('button:has-text("S’MACK!")')
      await p2.waitForSelector('.attack-alert', { timeout: 15000 })
      await p2.locator('.options button').first().click()
      await p1.locator('.options button').first().click().catch(() => {})
      ok('Lay the S’Mack attack reached the target and accepted a save answer')
    } else {
      await Promise.all([p1.locator('.options button').first().click(), p2.locator('.options button').first().click()])
    }
    const revealedAutomatically = await host.locator('.stage.phase-reveal').waitFor({ state: 'visible', timeout: 1200 }).then(() => true).catch(() => false)
    if (!revealedAutomatically) await host.click('button:has-text("Reveal answers now")')
    await host.waitForSelector('.phase-reveal', { timeout: 30000 })
    if (i < 4) await host.waitForFunction((previousRound) => {
      const stage = document.querySelector('.stage')
      const phase = [...(stage?.classList || [])].find((name) => name.startsWith('phase-'))
      const round = document.querySelector('.round')?.textContent?.trim() || ''
      return phase === 'phase-finale' || (phase === 'phase-question' && round !== previousRound)
    }, roundBefore, { timeout: 10000 }).catch(() => {})
  }

  await p1.waitForSelector('.big-buttons button', { timeout: 30000 })
  ok('Return of the Mack sequence reached Mack Madness')
  await Promise.all([p1.locator('.big-buttons button').nth(0).click(), p2.locator('.big-buttons button').nth(1).click()])
  try { await host.waitForSelector('.winner', { timeout: 40000 }) }
  catch (error) { console.log(`  finale state at timeout: ${(await host.locator('.spotlight').innerText().catch(() => '')).slice(0, 220)}`); throw error }
  ok('winner celebration rendered after rapid-fire answers')
  await host.waitForSelector('.results, .results-wrap', { timeout: 60000 })
  ok('show completed to final results')
  for (const [page, label] of [[host, 'host'], [p1, 'player one'], [p2, 'player two']]) {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    if (overflow > 1) fail(`${label}: horizontal overflow ${overflow}px`)
    else ok(`${label}: no horizontal overflow`)
  }
  console.log(`  show transitions: ${(await host.evaluate(() => window.__mackTransitions)).slice(0, 16).join(' -> ')}`)
} catch (error) {
  failures.push(error?.stack || String(error))
} finally {
  await browser.close()
}
for (const error of errors) fail(`console/page error: ${error}`)
if (failures.length) {
  console.error(`\nSMOKE FAILED (${failures.length}):\n${failures.map((x) => `- ${x}`).join('\n')}`)
  process.exit(1)
}
console.log('\nS’Mack Attack browser smoke passed.')
