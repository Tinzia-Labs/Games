/**
 * End-to-end Game Night journey: four phones stay in one room while they play
 * a full Trivia Takedown episode, VoteBox, and Bingo, with one TV display.
 *
 * Run from the repository root with `node scripts/game-night-journey-smoke.mjs`.
 * Override GAMES_BASE_URL to point at another private Games deployment.
 */
import { chromium } from 'playwright'

const base = (process.env.GAMES_BASE_URL || 'http://192.168.1.91').replace(/\/$/, '')
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const browser = await chromium.launch({ headless: true })
const phones = []
let display

async function snapshot(page, code) {
  return page.evaluate(async (roomCode) => {
    const token = localStorage.getItem(`tinzia-night:${roomCode}`)
    if (!token) throw new Error(`Missing Game Night token for ${roomCode}`)
    const response = await fetch(`/api/game-night/${roomCode}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!response.ok) throw new Error(`Game Night snapshot returned HTTP ${response.status}`)
    return response.json()
  }, code)
}

async function createPhone() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  phones.push(page)
  return page
}

async function waitForLobby(page) {
  await page.locator('.selection').waitFor({ state: 'visible', timeout: 15000 })
}

try {
  const leader = await createPhone()
  await leader.goto(`${base}/night/new`)
  await leader.locator('#leader-name').fill('JourneyPlayer1')
  await leader.getByRole('button', { name: /Create Game Night/ }).click()
  await leader.waitForURL(/\/night\/[A-HJ-NP-Z2-9]{6}$/)
  const code = new URL(leader.url()).pathname.split('/').pop()

  for (let index = 1; index < 4; index += 1) {
    const phone = await createPhone()
    await phone.goto(`${base}/night/${code}`)
    await phone.locator('input[placeholder="Your name"]').fill(`JourneyPlayer${index + 1}`)
    await phone.getByRole('button', { name: /Join room/ }).click()
    await phone.locator('.room-layout').waitFor({ state: 'visible' })
  }

  const displayContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  display = await displayContext.newPage()
  await display.goto(`${base}/night/${code}?display=1`)
  await display.locator('.room-layout').waitFor({ state: 'visible' })

  await leader.waitForFunction(async (roomCode) => {
    const token = localStorage.getItem(`tinzia-night:${roomCode}`)
    const response = await fetch(`/api/game-night/${roomCode}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!response.ok) return false
    const room = await response.json()
    return room.players.filter((player) => player.role === 'player' && player.connected).length === 4
  }, code, { timeout: 15000 })
  console.log(`ROOM ${code}: four connected phones and one TV`)

  await leader.getByRole('button', { name: /Select/ }).filter({ hasText: 'Trivia Takedown' }).click()
  await leader.locator('.start-game').click()
  let state = await snapshot(leader, code)
  const ttdTotal = state.state.total
  let ttdRounds = 0

  for (let attempt = 0; attempt < 140; attempt += 1) {
    state = await snapshot(leader, code)
    if (state.status === 'results') break
    if (state.state.phase === 'opening' || state.state.phase === 'reveal') {
      await delay(5200)
      continue
    }
    if (state.state.phase === 'question') {
      for (const phone of phones) await phone.locator('button.answer-choice').first().click()
      ttdRounds += 1
      await delay(250)
    }
  }
  if (ttdRounds !== ttdTotal) throw new Error(`Trivia Takedown finished ${ttdRounds}/${ttdTotal} rounds`)
  const finalTtdState = await snapshot(leader, code)
  if (finalTtdState.state.review?.length !== ttdTotal) {
    throw new Error(`Expected ${ttdTotal} review rounds after the episode; found ${finalTtdState.state.review?.length ?? 0}`)
  }
  await leader.locator('.review-round').first().waitFor({ state: 'visible', timeout: 10000 })
  await display.locator('.review-round').first().waitFor({ state: 'visible', timeout: 10000 })
  if (await leader.locator('.review-round').count() !== ttdTotal || await display.locator('.review-round').count() !== ttdTotal) {
    throw new Error('Trivia Takedown review is incomplete on the phone or TV display')
  }
  await leader.locator('.review-round').first().locator('summary').click()
  await leader.locator('.review-round').first().locator('.review-detail').waitFor({ state: 'visible' })
  await leader.getByRole('button', { name: /Return to Game Night/ }).click()
  await waitForLobby(leader)
  console.log(`Trivia Takedown: complete (${ttdRounds}/${ttdTotal}), ${ttdTotal} review cards on phone + TV, returned to the same room`)

  await leader.locator('.players li').filter({ hasText: 'JourneyPlayer2' })
    .getByRole('button', { name: 'Make leader' }).click()
  const newLeader = phones[1]
  await waitForLobby(newLeader)
  await newLeader.getByRole('button', { name: /Select/ }).filter({ hasText: 'VoteBox' }).click()
  await newLeader.locator('.start-game').click()

  let voteBoxRounds = 0
  for (let attempt = 0; attempt < 140; attempt += 1) {
    state = await snapshot(newLeader, code)
    if (state.status === 'results') break
    if (state.state.phase === 'reveal') {
      await delay(5200)
      continue
    }
    if (state.state.phase === 'guess') {
      for (const phone of phones) await phone.locator('button.option').first().click()
      voteBoxRounds += 1
      await delay(250)
    } else if (state.state.phase === 'rate') {
      for (const phone of phones) {
        for (let row = 0; row < 3; row += 1) {
          await phone.locator('.rating-row').nth(row).locator('button').nth(4).click()
        }
        await phone.getByRole('button', { name: 'Lock in ratings' }).click()
      }
      voteBoxRounds += 1
      await delay(250)
    }
  }
  if (voteBoxRounds !== 6) throw new Error(`VoteBox finished ${voteBoxRounds}/6 rounds`)
  await newLeader.getByRole('button', { name: /Return to Game Night/ }).click()
  await waitForLobby(newLeader)
  const lobbyPlayers = await newLeader.locator('.players li b').allTextContents()
  if (lobbyPlayers.length !== 4) throw new Error(`Expected 4 lobby players after VoteBox; found ${lobbyPlayers.length}`)
  console.log(`VoteBox: complete (${voteBoxRounds}/6), four players retained, leadership transferred to JourneyPlayer2, who controls Bingo`)

  await newLeader.getByRole('button', { name: /Select/ }).filter({ hasText: 'Bingo' }).click()
  await newLeader.locator('.start-game').click()
  await newLeader.locator('.bingo-game').waitFor({ state: 'visible', timeout: 15000 })
  await display.locator('.bingo-game').waitFor({ state: 'visible', timeout: 15000 })
  await display.reload()
  await display.locator('.bingo-game').waitFor({ state: 'visible', timeout: 15000 })
  const cardCells = await Promise.all(phones.map((phone) => phone.locator('.player-card .cell').count()))
  if (cardCells.some((count) => count !== 25)) throw new Error(`Expected 25 Bingo cells on each phone: ${cardCells}`)

  let bingoWinner = ''
  let calls = 0
  const callNext = newLeader.locator('.game-controls button')
  for (let attempt = 0; attempt < 80; attempt += 1) {
    for (let index = 0; index < phones.length; index += 1) {
      const room = await snapshot(phones[index], code)
      if (room.state.canClaim) {
        await phones[index].locator('button.claim').click()
        bingoWinner = `JourneyPlayer${index + 1}`
        break
      }
    }
    if (bingoWinner) break
    if (await callNext.isDisabled()) break
    await callNext.click()
    calls += 1
    await delay(180)
  }
  if (!bingoWinner) throw new Error(`No Bingo claim after ${calls} calls`)
  await newLeader.getByRole('button', { name: /Return to Game Night/ }).click()
  await waitForLobby(newLeader)
  const finalPlayers = await newLeader.locator('.players li b').allTextContents()
  const expectedPlayers = ['JourneyPlayer1', 'JourneyPlayer2', 'JourneyPlayer3', 'JourneyPlayer4']
  if (expectedPlayers.some((name) => !finalPlayers.includes(name))) {
    throw new Error(`Players did not persist after Bingo: ${finalPlayers.join(', ')}`)
  }

  console.log(JSON.stringify({
    room: code,
    ttdRounds: `${ttdRounds}/${ttdTotal}`,
    voteBoxRounds: `${voteBoxRounds}/6`,
    bingoWinner,
    bingoCalls: calls,
    phoneCards: cardCells,
    tvAfterRefresh: await display.locator('.bingo-game').count(),
    lobbyPlayers: finalPlayers,
  }, null, 2))
} finally {
  await browser.close()
}
