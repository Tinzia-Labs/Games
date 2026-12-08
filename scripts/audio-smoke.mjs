/**
 * Real-browser smoke for audio-clip trivia support against a running dev server.
 * Drives the (auth-free) editor preview for a guess round: setting an `audio` URL
 * renders the AudioClip control on the big-screen preview (play/pause does not
 * crash), the phone preview shows a "listen to the big screen" hint, and a broken
 * URL degrades to a clean "couldn't load" no-op. Run:
 *   pnpm dev   # in one shell
 *   node scripts/audio-smoke.mjs
 */
import { chromium } from 'playwright'

const BASE = process.env.BASE_URL || 'http://localhost:3000'
const ok = (m) => console.log(`  ✓ ${m}`)
const step = (m) => console.log(`• ${m}`)

// A real 0.5 s 440 Hz mono 16-bit WAV, so the smoke can prove decode + playback.
function toneWav(seconds = 0.5, rate = 8000) {
  const n = Math.round(seconds * rate)
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + n * 2, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + i * 2)
  return `data:audio/wav;base64,${b.toString('base64')}`
}
const TONE_WAV = toneWav()

async function run() {
  // Headless has no user gesture; allow play() so playback is actually exercised.
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  try {
    step('Audio clip: editor preview renders the player, the phone hint, and a no-op')
    await page.goto(`${BASE}/editor/guess`)
    const audioInput = page.locator('label.sf-field:has(span.sf-label:text-is("Audio")) input')
    await audioInput.waitFor({ timeout: 40000 })
    ok('opened the guess editor (no login needed)')

    await audioInput.fill(TONE_WAV)
    // Previews render inside same-origin device-viewport iframes (PreviewFrame) and
    // the preview stage is `inert`, so query inside the frame and drive the media
    // element directly instead of clicking.
    await page.click('.ed-pt-btn:has-text("Big screen")')
    const screen = page.frameLocator('.ed-screen-device iframe').first()
    await screen.locator('.ed-bs-audio .clip-btn').waitFor({ timeout: 40000 })
    ok('big-screen preview renders the AudioClip control')

    // The clip must actually decode and play, not just draw a button.
    const played = await screen.locator('.ed-bs-audio audio').evaluate(async (el) => {
      if (el.readyState < 1) {
        await new Promise((resolve, reject) => {
          el.addEventListener('loadedmetadata', resolve, { once: true })
          el.addEventListener('error', () => reject(new Error('media error')), { once: true })
        })
      }
      await el.play()
      await new Promise((r) => setTimeout(r, 300))
      const t = el.currentTime
      el.pause()
      return { duration: el.duration, advanced: t > 0, error: el.error ? el.error.code : null }
    })
    if (!(played.duration > 0.4) || !played.advanced || played.error) throw new Error(`clip did not play: ${JSON.stringify(played)}`)
    ok(`clip decoded (${played.duration.toFixed(2)}s) and playback advanced`)
    if (errors.length) throw new Error(`playback raised a page error: ${errors[0]}`)

    // The phone preview shows a hint instead of echoing the clip on every device.
    await page.click('.ed-pt-btn:has-text("Phone")')
    const phone = page.frameLocator('.ed-phone-screen iframe').first()
    await phone.locator('.ed-audio-hint:has-text("big screen")').waitFor({ timeout: 40000 })
    ok('phone preview shows the "listen to the big screen" hint')

    // A broken URL degrades to a clean "couldn't load" no-op (not a crash). Same
    // origin, so the check never leaves the deployment.
    await audioInput.fill(`${BASE}/definitely-not-audio.mp3`)
    await page.click('.ed-pt-btn:has-text("Big screen")')
    await screen.locator('.ed-bs-audio .clip-dead, .ed-bs-audio.dead').first().waitFor({ timeout: 40000 })
    if (errors.length) throw new Error(`a broken clip raised a page error: ${errors[0]}`)
    ok('a broken clip degrades to a clean no-op')

    console.log('\nPASS: audio-smoke')
  } finally {
    await browser.close()
  }
}

run().catch((e) => {
  console.error('\nFAIL:', e.message)
  process.exit(1)
})
