<script setup lang="ts">
import { flagshipGames, gameCatalog } from '@doot-games/games/catalog'
import { themeList } from '@doot-games/themes'
import HomeActionArt from '~/components/home/HomeActionArt.vue'
import FeaturedGameArtwork from '~/components/home/FeaturedGameArtwork.vue'
import { chooseSpatialTarget } from '~/utils/spatialNavigation'

useDootSeo({
  title: 'Games by Tinzia-Labs · Game Night',
  description: 'Good games. Great company. Pick a game and bring everyone together.',
})

const joinCode = ref('')
const joinOpen = ref(false)
const settingsOpen = ref(false)
const menu = ref<HTMLElement | null>(null)
const theme = useState('doot-theme', () => 'doot')
const featuredOrder = ['smack-attack', 'votebox', 'bingo', 'retro-arcade', 'circuit-cypher', 'quiz-or-die', 'quip-clash']
const featured = featuredOrder.map((id) => flagshipGames.find((game) => game.id === id) ?? gameCatalog.find((game) => game.id === id)).filter((game) => game != null)
let gamepadFrame = 0
let activeNightTimer: ReturnType<typeof setInterval> | undefined
let activeNightLoading = false
let lastGamepadDirection = ''
let lastGamepadMove = 0
let lastGamepadActivate = false

async function joinRoom() {
  const code = joinCode.value.trim().toUpperCase()
  if (code.length === 4) { await navigateTo(`/play/${code}`); return }
  if (code.length !== 6 || !joinName.value.trim()) return
  try {
    const result = await $fetch<{ code: string; token: string }>('/api/game-night/join', { method: 'POST', body: { code, name: joinName.value } })
    localStorage.setItem(`tinzia-night:${result.code}`, result.token)
    localStorage.setItem('tinzia-active-night', result.code)
    await navigateTo(`/night/${result.code}`)
  } catch (e: unknown) { joinError.value = e instanceof Error ? e.message : 'Could not join that Game Night.' }
}
const joinName = ref('')
const joinError = ref('')
const activeNight = ref<{ code: string; players: Array<{ role: string; connected: boolean }> } | null>(null)

function focusDirection(direction: 'left' | 'right' | 'up' | 'down') {
  const active = document.activeElement
  if (!(active instanceof HTMLElement) || !active.matches('[data-spatial]')) return
  const nodes = [...document.querySelectorAll<HTMLElement>('[data-spatial]')]
    .filter((node) => node.offsetParent !== null)
    .map((node) => {
      const rect = node.getBoundingClientRect()
      return { id: node, rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height } }
    })
  const rect = active.getBoundingClientRect()
  const target = chooseSpatialTarget({ left: rect.left, top: rect.top, width: rect.width, height: rect.height }, nodes, direction)
  target?.id.focus()
}

function focusDefaultAction() {
  const visible = [...document.querySelectorAll<HTMLElement>('[data-spatial]')]
    .filter((node) => node.offsetParent !== null)
  const target = visible.find((node) => node.classList.contains('action-primary')) ?? visible[0]
  target?.focus()
  return target ?? null
}

function onHomeKeydown(event: KeyboardEvent) {
  const directions = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as const
  if (!(event.key in directions)) return
  if (document.activeElement === document.body || document.activeElement === document.documentElement) focusDefaultAction()
  if (!(document.activeElement instanceof HTMLElement) || !document.activeElement.matches('[data-spatial]')) return
  event.preventDefault()
  focusDirection(directions[event.key as keyof typeof directions])
}

function pollGamepad() {
  const pad = navigator.getGamepads?.().find((candidate) => candidate?.connected)
  if (pad) {
    const x = pad.axes[0] ?? 0
    const y = pad.axes[1] ?? 0
    const direction = Math.max(Math.abs(x), Math.abs(y)) < 0.6 ? '' : Math.abs(x) > Math.abs(y) ? x < 0 ? 'left' : 'right' : y < 0 ? 'up' : 'down'
    const now = performance.now()
    if (direction && (direction !== lastGamepadDirection || now - lastGamepadMove > 260)) {
      if (document.activeElement === document.body || document.activeElement === document.documentElement) focusDefaultAction()
      focusDirection(direction)
      lastGamepadMove = now
    }
    lastGamepadDirection = direction
    const activate = !!(pad.buttons[0]?.pressed || pad.buttons[1]?.pressed)
    if (activate && !lastGamepadActivate) {
      const active = document.activeElement instanceof HTMLElement && document.activeElement.matches('[data-spatial]')
        ? document.activeElement
        : focusDefaultAction()
      active?.click()
    }
    lastGamepadActivate = activate
  } else {
    lastGamepadDirection = ''
    lastGamepadActivate = false
  }
  gamepadFrame = requestAnimationFrame(pollGamepad)
}

function onOutsideClick(event: MouseEvent) {
  if (menu.value && !menu.value.contains(event.target as Node)) settingsOpen.value = false
}

async function refreshActiveNight() {
  if (activeNightLoading) return
  const code = localStorage.getItem('tinzia-active-night')
  const token = code ? localStorage.getItem(`tinzia-night:${code}`) : null
  if (!code || !token) { activeNight.value = null; return }
  activeNightLoading = true
  try {
    await $fetch(`/api/game-night/${code}/heartbeat`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
    activeNight.value = await $fetch(`/api/game-night/${code}`, { headers: { Authorization: `Bearer ${token}` } })
  } catch {
    activeNight.value = null
    localStorage.removeItem('tinzia-active-night')
  } finally { activeNightLoading = false }
}

onMounted(() => {
  void refreshActiveNight()
  activeNightTimer = setInterval(() => void refreshActiveNight(), 5000)
  window.addEventListener('keydown', onHomeKeydown)
  document.addEventListener('click', onOutsideClick)
  gamepadFrame = requestAnimationFrame(pollGamepad)
})
onBeforeUnmount(() => {
  if (activeNightTimer) clearInterval(activeNightTimer)
  window.removeEventListener('keydown', onHomeKeydown)
  document.removeEventListener('click', onOutsideClick)
  cancelAnimationFrame(gamepadFrame)
})
</script>

<template>
  <main class="home">
    <header class="home-top">
      <NuxtLink to="/" class="brand" aria-label="Games by Tinzia-Labs home">
        <GamesBrand />
      </NuxtLink>
      <div class="top-actions">
        <NuxtLink :to="activeNight ? `/night/${activeNight.code}` : '/night/new'" class="room-pill" data-spatial :aria-label="activeNight ? `Game Night ${activeNight.code}, ${activeNight.players.filter(p => p.role === 'player' && p.connected).length} players connected` : 'No active Game Night. Start a Game Night to create a room'">
          <span class="live-dot" :class="{ connected: activeNight }" />
          <span class="room-copy"><strong>{{ activeNight ? `Room ${activeNight.code}` : 'No active Game Night' }}</strong><small>{{ activeNight ? `${activeNight.players.filter(p => p.role === 'player' && p.connected).length} players connected` : 'Start a game to create a room' }}</small></span>
          <span class="room-arrow" aria-hidden="true">↗</span>
        </NuxtLink>
        <div ref="menu" class="settings-wrap">
          <button class="round-button" type="button" :aria-expanded="settingsOpen" aria-label="Open settings and links" @click.stop="settingsOpen = !settingsOpen">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.7a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z"/><path d="m19.2 13.8 1.2.9-1.2 2.1-1.4-.5a7.7 7.7 0 0 1-1.5.9l-.2 1.5h-2.4l-.4-1.4a7.3 7.3 0 0 1-1.8 0l-.7 1.2-2.1-1.2.5-1.4a7.7 7.7 0 0 1-.9-1.5l-1.5-.2v-2.4l1.4-.4a7.3 7.3 0 0 1 0-1.8l-1.2-.7 1.2-2.1 1.4.5a7.7 7.7 0 0 1 1.5-.9l.2-1.5h2.4l.4 1.4a7.3 7.3 0 0 1 1.8 0l.7-1.2 2.1 1.2-.5 1.4a7.7 7.7 0 0 1 .9 1.5l1.5.2v2.4l-1.4.4a7.3 7.3 0 0 1 0 1.8Z"/></svg>
          </button>
          <Transition name="menu">
            <div v-if="settingsOpen" class="settings-menu">
              <span class="menu-label">Your Games</span>
              <NuxtLink to="/explore">Browse library</NuxtLink>
              <NuxtLink to="/decks">Decks</NuxtLink>
              <NuxtLink to="/editor/custom">Game Builder</NuxtLink>
              <NuxtLink to="/mine">Your Games</NuxtLink>
              <NuxtLink to="/saved">Saved Games</NuxtLink>
              <span class="menu-label theme-label">Theme</span>
              <div class="theme-choices" role="group" aria-label="Choose a theme"><button v-for="t in themeList" :key="t.id" type="button" :title="t.name" :aria-label="`Theme: ${t.name}`" :aria-pressed="theme === t.id" :class="{ selected: theme === t.id }" :style="{ background: `linear-gradient(135deg, ${t.tokens.primary}, ${t.tokens.c1})` }" @click="theme = t.id" /></div>
              <NuxtLink to="/account">Profile and settings</NuxtLink>
              <NuxtLink to="/support">Support</NuxtLink>
              <NuxtLink to="/about">About Tinzia-Labs</NuxtLink>
            </div>
          </Transition>
        </div>
        <AccountMenu compact />
      </div>
    </header>

    <section class="hero" aria-labelledby="home-title">
      <div class="hero-glow teal" aria-hidden="true" /><div class="hero-glow amber" aria-hidden="true" />
      <div class="hero-title">
        <span class="eyebrow">TINZIA-LABS PRESENTS</span>
        <h1 id="home-title">Game Night</h1>
        <p>Good games. Great company.</p>
      </div>
      <nav class="actions" aria-label="Game Night actions">
        <NuxtLink to="/night/new" class="action-card action-primary" data-spatial>
          <HomeActionArt kind="quick-play" />
          <span class="action-label"><strong>Quick Play</strong><span>Pick a game and get the room going</span></span><span class="action-arrow" aria-hidden="true">↗</span>
        </NuxtLink>
        <NuxtLink to="/explore" class="action-card" data-spatial>
          <HomeActionArt kind="library" />
          <span class="action-label"><strong>Library</strong><span>Browse the full collection</span></span><span class="action-arrow" aria-hidden="true">↗</span>
        </NuxtLink>
        <button type="button" class="action-card" data-spatial @click="joinOpen = true">
          <HomeActionArt kind="join" />
          <span class="action-label"><strong>Join with your Phone</strong><span>Enter a room code to join a game</span></span><span class="action-arrow" aria-hidden="true">↗</span>
        </button>
        <NuxtLink to="/editor/custom" class="action-card" data-spatial>
          <HomeActionArt kind="builder" />
          <span class="action-label"><strong>Game Builder</strong><span>Make a game night your own</span></span><span class="action-arrow" aria-hidden="true">↗</span>
        </NuxtLink>
      </nav>
    </section>

    <section class="featured" aria-labelledby="featured-title">
      <div class="section-heading"><div><span class="eyebrow">PICK YOUR NEXT GAME</span><h2 id="featured-title">Featured Games</h2></div><NuxtLink to="/explore" class="browse-link" data-spatial>Browse all games <span aria-hidden="true">→</span></NuxtLink></div>
      <div class="game-rail">
        <NuxtLink v-for="game in featured" :key="game.id" :to="game.id === 'smack-attack' ? '/night/new' : `/game/${game.id}`" class="game-card" data-spatial :aria-label="game.id === 'smack-attack' ? 'Start a server-hosted Trivia Takedown Game Night' : `Open ${game.name}`">
          <FeaturedGameArtwork :game-id="game.id" />
          <span class="game-name">{{ game.name }}</span>
        </NuxtLink>
      </div>
    </section>

    <Transition name="fade">
      <div v-if="joinOpen" class="modal-scrim" @click.self="joinOpen = false">
        <form class="join-modal" @submit.prevent="joinRoom">
          <button class="modal-close" type="button" aria-label="Close" @click="joinOpen = false">×</button>
          <span class="eyebrow">JOIN GAME NIGHT</span><h2>Got a room code?</h2><p>Enter the code shown on the big screen.</p>
          <label for="room-code">Room code</label><input id="room-code" v-model="joinCode" autofocus maxlength="6" autocomplete="off" placeholder="ABC123" @input="joinCode = joinCode.toUpperCase()" />
          <template v-if="joinCode.trim().length === 6"><label for="join-name">Your name</label><input id="join-name" v-model="joinName" maxlength="32" autocomplete="name" placeholder="Name" /></template>
          <p v-if="joinError" class="join-error" role="alert">{{ joinError }}</p>
          <button type="submit" class="join-submit" :disabled="![4, 6].includes(joinCode.trim().length) || (joinCode.trim().length === 6 && !joinName.trim())">Join Game Night <span aria-hidden="true">→</span></button>
        </form>
      </div>
    </Transition>
  </main>
</template>

<style scoped>
.home{--bg:#101518;--panel:#182126;--panel-hi:#1e2b30;--ink:#f2f3ef;--muted:#9eabb0;--teal:#20d6cd;--amber:#ffb83d;min-height:100vh;padding:0 2.6vw 24px;overflow:hidden;background:radial-gradient(ellipse at 0 5%,#0b797733,transparent 36%),radial-gradient(ellipse at 100% 0,#98612022,transparent 32%),var(--bg);color:var(--ink)}
.home-top{height:74px;display:flex;align-items:center;justify-content:space-between;position:relative;z-index:5}.brand{display:flex;align-items:center;width:180px}.brand :deep(.games-brand){gap:9px}.brand :deep(.brand-mark){width:40px;height:32px}.brand :deep(.brand-copy strong){font-size:24px}.top-actions{display:flex;align-items:center;gap:12px}.room-pill{display:flex;align-items:center;gap:10px;padding:8px 14px 8px 11px;border:1px solid #3a4a4c;border-radius:999px;background:#172226;color:var(--ink);text-decoration:none;min-width:245px}.live-dot{width:9px;height:9px;border-radius:50%;background:#849196;box-shadow:0 0 0 4px #84919620}.live-dot.connected{background:var(--teal);box-shadow:0 0 0 4px #20d6cd24}.room-copy strong,.room-copy small{display:block}.room-copy strong{font:700 12px/1.3 var(--font-display,system-ui)}.room-copy small{font:500 10px/1.3 var(--font-display,system-ui);color:var(--muted)}.room-arrow{margin-left:auto;color:var(--teal);font-size:17px}.round-button{width:40px;height:40px;border:1px solid #39464b;border-radius:50%;background:#192226;color:#d8e0e1;display:grid;place-items:center;cursor:pointer}.round-button svg{width:19px;height:19px;stroke:currentColor;stroke-width:1.6;fill:none;stroke-linecap:round;stroke-linejoin:round}.settings-wrap{position:relative}.settings-menu{position:absolute;right:0;top:50px;width:230px;padding:9px;border:1px solid #354348;border-radius:14px;background:#1a2429;box-shadow:0 16px 50px #0008;display:grid;gap:3px}.settings-menu a{padding:9px 11px;border-radius:8px;color:#e6eceb;text-decoration:none;font-size:12px}.settings-menu a:hover,.settings-menu a:focus-visible{background:#27363a;outline:none}.menu-label{padding:6px 11px 4px;color:var(--teal);font:700 10px var(--font-mono,monospace);letter-spacing:.13em;text-transform:uppercase}.theme-choices{display:flex;gap:8px;padding:4px 11px 8px}.theme-choices button{width:23px;height:23px;border:2px solid #314247;border-radius:8px;cursor:pointer}.theme-choices button.selected{outline:2px solid white;outline-offset:2px}
.hero{display:block;position:relative;padding-top:29px}.hero-glow{position:absolute;width:42vw;height:38vw;max-height:460px;top:-70px;filter:blur(75px);opacity:.13;pointer-events:none}.hero-glow.teal{left:-17vw;background:radial-gradient(ellipse,#13aca7,transparent 68%)}.hero-glow.amber{right:-21vw;background:radial-gradient(ellipse,#c27d21,transparent 65%)}.hero-title{position:relative;text-align:center;margin-bottom:27px}.eyebrow{color:var(--teal);font:700 10px/1.3 var(--font-mono,monospace);letter-spacing:.2em}.hero-title h1{margin:8px 0 5px;font:760 clamp(46px,5.2vw,74px)/.98 Inter,ui-sans-serif,system-ui,sans-serif;letter-spacing:-.055em}.hero-title p{margin:0;color:#bec8c8;font:500 clamp(14px,1.4vw,19px)/1.4 Inter,ui-sans-serif,system-ui,sans-serif;letter-spacing:.01em}
.actions{position:relative;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;max-width:1840px;margin:0 auto}.action-card{position:relative;display:flex;flex-direction:column;align-items:stretch;min-width:0;height:clamp(190px,27vh,310px);padding:0;border:1px solid #344348;border-radius:19px;overflow:hidden;text-align:left;text-decoration:none;color:var(--ink);background:linear-gradient(145deg,#1c292d,#171f23 75%);box-shadow:0 18px 42px #0002;cursor:pointer;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}.action-card:hover{transform:translateY(-4px);border-color:#567275;box-shadow:0 24px 52px #0005}.action-card:focus-visible,.game-card:focus-visible,.browse-link:focus-visible,.room-pill:focus-visible{outline:3px solid var(--amber);outline-offset:3px}.action-primary{border-color:#237d7a;background:linear-gradient(145deg,#173639,#182327 78%)}.action-primary:hover{border-color:var(--teal)}.action-card :deep(.action-art){height:72%;min-height:0;flex:1;width:100%}.action-label{position:relative;display:block;padding:0 17px 16px}.action-label strong{display:block;font:800 clamp(16px,1.5vw,21px)/1.2 var(--font-display,system-ui);letter-spacing:-.025em}.action-label span{display:block;margin-top:5px;color:#9dabad;font:500 clamp(11px,1vw,13px)/1.35 var(--font-display,system-ui)}.action-arrow{position:absolute;right:15px;bottom:15px;color:var(--teal);font-size:20px;transition:transform .15s}.action-card:hover .action-arrow{transform:translate(2px,-2px)}
.featured{width:100%;max-width:1840px;margin:34px auto 0}.section-heading{display:flex;align-items:end;justify-content:space-between;margin-bottom:13px}.section-heading h2{margin:4px 0 0;font:780 clamp(21px,2vw,27px)/1.15 Inter,ui-sans-serif,system-ui,sans-serif;letter-spacing:-.035em}.browse-link{display:flex;align-items:center;gap:7px;padding:8px 0;color:#d3dddc;text-decoration:none;font-size:12px}.browse-link span{color:var(--teal);font-size:17px}.game-rail{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:13px}.game-card{min-width:0;color:var(--ink);text-decoration:none}.game-card :deep(.art){width:100%;aspect-ratio:16/9;border:1px solid #344348;border-radius:12px;overflow:hidden;background:#192226;transition:transform .18s,border-color .18s}.game-card:hover :deep(.art){transform:translateY(-3px);border-color:#7b9698}.game-card :deep(svg){display:block;width:100%;height:100%}.game-name{display:block;margin-top:7px;font:700 clamp(11px,1.05vw,14px)/1.25 var(--font-display,system-ui);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.modal-scrim{position:fixed;z-index:20;inset:0;display:grid;place-items:center;padding:20px;background:#080d10c9;backdrop-filter:blur(8px)}.join-modal{position:relative;width:min(100%,430px);padding:32px;border:1px solid #3b5154;border-radius:20px;background:#172125;box-shadow:0 25px 80px #0009}.modal-close{position:absolute;top:13px;right:16px;border:0;background:none;color:#a8b7b9;font-size:28px;cursor:pointer}.join-modal h2{margin:9px 0 5px;font:800 29px var(--font-display,system-ui);letter-spacing:-.04em}.join-modal p{margin:0 0 22px;color:var(--muted);font-size:14px}.join-modal label{display:block;margin:11px 0 7px;font-size:12px;font-weight:700}.join-modal input{width:100%;height:55px;padding:0 17px;border:1px solid #43575a;border-radius:11px;outline:none;background:#0f171a;color:var(--ink);font:800 22px var(--font-mono,monospace);letter-spacing:.2em;text-align:center}.join-modal input:focus{border-color:var(--teal);box-shadow:0 0 0 3px #20d6cd2b}.join-submit{display:flex;justify-content:space-between;align-items:center;width:100%;margin-top:12px;padding:15px 18px;border:0;border-radius:10px;background:var(--teal);color:#102021;font:800 14px var(--font-display,system-ui);cursor:pointer}.join-submit:disabled{opacity:.4;cursor:not-allowed}.join-error{margin:10px 0 0!important;color:#ff8278!important;font-size:12px!important}.fade-enter-active,.fade-leave-active,.menu-enter-active,.menu-leave-active{transition:opacity .14s,transform .14s}.fade-enter-from,.fade-leave-to{opacity:0}.menu-enter-from,.menu-leave-to{opacity:0;transform:translateY(-5px)}
@media(min-width:1600px){.home-top{height:82px}.hero{padding-top:42px}.hero-title{margin-bottom:33px}.featured{margin-top:39px}}
@media(max-width:1100px){.actions{gap:10px}.action-card{height:clamp(205px,24vw,260px);border-radius:15px}.action-label{padding:0 12px 13px}.game-rail{gap:9px}.featured{margin-top:25px}}
@media(max-width:760px){.home{padding:0 18px 28px}.home-top{height:66px}.brand{width:135px}.top-actions{gap:8px}.room-pill{min-width:0;padding:8px 10px}.room-copy small{display:none}.room-copy strong{font-size:10px}.room-arrow{display:none}.round-button{width:36px;height:36px}.hero{padding-top:31px}.hero-title{margin-bottom:21px}.actions{grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}.action-card{height:clamp(180px,43vw,245px)}.action-label strong{font-size:16px}.action-label span{font-size:11px}.action-arrow{right:11px;bottom:12px}.featured{margin-top:28px}.game-rail{grid-template-columns:repeat(2,minmax(0,1fr));gap:15px 11px}.game-name{font-size:13px}.section-heading{margin-bottom:10px}}
@media(max-height:760px) and (min-width:761px){.home{padding-bottom:12px}.hero{padding-top:14px}.hero-title{margin-bottom:17px}.featured{margin-top:18px}}@media(max-width:420px){.home{padding:0 13px 24px}.brand{width:115px}.room-pill{padding:7px 8px;gap:7px}.room-copy strong{font-size:9px}.hero-title h1{font-size:46px}.actions{gap:8px}.action-card{height:176px;border-radius:13px}.action-label{padding:0 10px 11px}.action-label strong{font-size:14px}.action-label span{max-width:85%;font-size:10px}.game-rail{gap:13px 8px}}
@media(prefers-reduced-motion:reduce){.action-card,.action-arrow,.game-card :deep(.art),.fade-enter-active,.fade-leave-active,.menu-enter-active,.menu-leave-active{transition:none!important}.action-card:hover,.game-card:hover :deep(.art){transform:none}}
</style>
