<script setup lang="ts">
import { flagshipGames, gameCatalog } from '@doot-games/games/catalog'
import { themeList } from '@doot-games/themes'
import { QrCode } from '@doot-games/ui'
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
const featuredOrder = ['smack-attack', 'votebox', 'bingo', 'retro-arcade']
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
const connectedPlayers = computed(() => activeNight.value?.players.filter((player) => player.role === 'player' && player.connected).length ?? 0)
const roomJoinUrl = computed(() => activeNight.value && import.meta.client ? `${window.location.origin}/night/${activeNight.value.code}` : '')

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
        <NuxtLink :to="activeNight ? `/night/${activeNight.code}` : '/night/new'" class="player-pill" data-spatial :aria-label="activeNight ? `${connectedPlayers} players connected to room ${activeNight.code}` : 'No active players. Start a Game Night to create a room'">
          <svg viewBox="0 0 28 24" aria-hidden="true"><path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm10-1a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2 20c0-4 3-6 7-6s7 2 7 6v1H2v-1Zm14 1v-1c0-2.2-1-4-2.7-5 1-.7 2.3-1 3.7-1 4 0 7 2 7 6v1h-8Z"/></svg>
          <strong>{{ connectedPlayers }} {{ connectedPlayers === 1 ? 'Player' : 'Players' }}</strong>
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
        <NuxtLink :to="activeNight ? `/night/${activeNight.code}` : '/night/new'" class="room-pill" :class="{ 'room-active': activeNight }" data-spatial :aria-label="activeNight ? `Open room ${activeNight.code}` : 'Start a Game Night and create a room code'">
          <span class="live-dot" :class="{ connected: activeNight }" />
          <span class="room-copy"><strong>{{ activeNight ? 'ROOM CODE' : 'YOUR GAME NIGHT' }}</strong><b>{{ activeNight ? activeNight.code : 'Start a room to invite everyone' }}</b></span>
          <span class="room-arrow" aria-hidden="true">{{ activeNight ? '↗' : '→' }}</span>
        </NuxtLink>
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

    <section class="phone-join" aria-labelledby="phone-join-title">
      <div class="phone-join-lead">
        <span class="phone-illustration" aria-hidden="true"><svg viewBox="0 0 72 88"><path d="M22 8h29a7 7 0 0 1 7 7v57a7 7 0 0 1-7 7H22a7 7 0 0 1-7-7V15a7 7 0 0 1 7-7Z"/><path d="M28 15h17M29 66h15M25 29h6v6h-6zm12 0h6v6h-6zm12 0h1v6h-1zM25 41h6v6h-6zm12 0h6v6h-6zm12 0h1v6h-1z"/><circle cx="50" cy="18" r="7"/></svg></span>
        <div><span class="join-eyebrow">EVERYONE PLAYS ON THEIR PHONE</span><h2 id="phone-join-title">Join from your phone</h2><p>{{ activeNight ? 'Scan the code or enter the room code to join this Game Night.' : 'Start a Game Night and your room code and QR invite will appear here.' }}</p></div>
      </div>
      <ol class="join-steps" aria-label="How to join">
        <li><span>1</span><p>Open Games by Tinzia-Labs<br>on your phone</p></li>
        <li><span>2</span><p>Enter the room code <b>{{ activeNight?.code ?? 'when it appears' }}</b></p></li>
        <li><span>3</span><p><strong>You’re in!</strong><br>Wait for the Party Leader</p></li>
      </ol>
      <div class="join-qr-wrap">
        <QrCode v-if="activeNight && roomJoinUrl" :value="roomJoinUrl" :size="116" class="home-qr" />
        <NuxtLink v-else to="/night/new" class="qr-start" aria-label="Start a Game Night to create an invite QR code"><span>＋</span><small>Start a<br>Game Night</small></NuxtLink>
      </div>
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

/* Large-screen composition: keep the launch surface readable from the couch. */
.home{--ink:#f5f7f5;--muted:#a1aeb6;min-height:100svh;padding:0 2.45vw 30px;overflow-x:hidden;overflow-y:auto;background:radial-gradient(ellipse at 8% 7%,#0c878044,transparent 31%),radial-gradient(ellipse at 94% 4%,#a46a2b2e,transparent 29%),radial-gradient(ellipse at 54% 48%,#1a30351c,transparent 45%),#101518;color:var(--ink);font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.home-top{height:clamp(70px,7.1vh,88px)}
.brand{width:205px}.brand :deep(.games-brand){gap:10px}.brand :deep(.brand-mark){width:42px;height:34px}.brand :deep(.brand-copy strong){font-size:25px;letter-spacing:-.035em}
.room-pill{gap:11px;padding:9px 15px 9px 12px;border-color:#45585a;background:linear-gradient(130deg,#1a292d,#151d21);min-width:250px;box-shadow:0 6px 22px #0002}.room-pill:hover{border-color:#718786}.live-dot{flex:none}.round-button{width:42px;height:42px;border-color:#405055;background:linear-gradient(145deg,#1d292e,#141c20);transition:border-color .18s,background .18s}.round-button:hover{border-color:#798986;background:#222d31}
.hero{padding-top:clamp(24px,4vh,48px)}
.hero-glow{width:46vw;height:42vw;max-height:520px;top:-85px;filter:blur(82px);opacity:.17}.hero-glow.teal{left:-18vw}.hero-glow.amber{right:-20vw}
.hero-title{margin-bottom:clamp(23px,3.1vh,36px)}
.eyebrow{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.hero-title h1{margin:10px 0 7px;font:720 clamp(52px,5.5vw,88px)/.96 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:-.065em}
.hero-title p{color:#c2cccb;font:500 clamp(15px,1.35vw,20px)/1.45 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.actions{gap:clamp(12px,1.25vw,24px)}
.action-card{align-items:center;height:clamp(205px,28vh,322px);padding:clamp(10px,1.2vw,20px) 0 0;border-color:#35454a;border-radius:clamp(17px,1.4vw,25px);text-align:center;background:linear-gradient(147deg,#263238 0%,#20292e 48%,#1a2226 100%);box-shadow:0 18px 44px #0003,inset 0 1px #ffffff08;transition:transform .2s,border-color .2s,box-shadow .2s,background .2s}
.action-card::before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at 50% 0,#b7d4d00a,transparent 58%);pointer-events:none}
.action-card:hover{border-color:#637579;box-shadow:0 24px 52px #0005,inset 0 1px #ffffff12}
.action-primary{border-color:#35454a;background:linear-gradient(147deg,#263238 0%,#20292e 48%,#1a2226 100%)}.action-primary:hover{border-color:#617477}
.action-card:focus-visible,.game-card:focus-visible,.browse-link:focus-visible,.room-pill:focus-visible,.round-button:focus-visible{outline:3px solid #20d6cd;outline-offset:3px;box-shadow:0 0 0 6px #20d6cd20,0 0 32px #20d6cd28}
.action-card :deep(.action-art){position:relative;display:block;width:min(76%,clamp(132px,13vw,218px));max-height:66%;height:auto;flex:none;margin:0 auto;filter:drop-shadow(0 16px 20px #0005)}
.action-label{width:100%;margin-top:auto;padding:0 clamp(12px,1.4vw,24px) clamp(19px,2.1vh,26px);text-align:center}
.action-label strong{font:700 clamp(17px,1.45vw,23px)/1.2 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:-.035em}
.action-label span{margin:7px auto 0;max-width:28ch;color:#b1bdbf;font:450 clamp(12px,.92vw,15px)/1.4 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.action-arrow{right:16px;bottom:14px;color:#93a9a7;font-size:18px;transition:color .15s,transform .15s}.action-card:hover .action-arrow,.action-card:focus-visible .action-arrow{color:#20d6cd;transform:translate(2px,-2px)}
.featured{margin:clamp(31px,3.6vh,44px) auto 0}
.section-heading{margin-bottom:15px}.section-heading h2{margin:5px 0 0;font:690 clamp(24px,2vw,32px)/1.1 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:-.045em}
.browse-link{padding:8px 2px;font:500 13px Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.browse-link span{font-size:19px}
.game-rail{display:flex;gap:clamp(12px,1.1vw,20px);overflow-x:auto;overflow-y:hidden;padding:2px 4px 14px;scroll-snap-type:x mandatory;scroll-padding-inline:4px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.game-rail::-webkit-scrollbar{display:none}
.game-card{display:block;flex:0 0 clamp(190px,18vw,320px);scroll-snap-align:start}
.game-card :deep(.art){border-radius:14px;box-shadow:0 11px 28px #0004;transition:transform .22s,border-color .22s,box-shadow .22s}.game-card:hover :deep(.art){transform:translateY(-4px) scale(1.012);border-color:#68817e;box-shadow:0 17px 36px #0006}.game-card:focus-visible :deep(.art){border-color:#20d6cd;box-shadow:0 0 0 2px #20d6cd66,0 0 24px #20d6cd26}
.game-name{margin-top:9px;color:#e3e9e8;font:600 clamp(13px,.95vw,16px)/1.25 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
@media(min-width:1600px){.home-top{height:88px}.hero{padding-top:48px}.featured{margin-top:43px}}
@media(max-width:1100px){.actions{gap:10px}.action-card{height:clamp(205px,28vw,285px);border-radius:18px}.action-label{padding-bottom:17px}.game-rail{gap:12px}.featured{margin-top:29px}}
@media(max-width:760px){.home{padding:0 18px 28px}.home-top{height:66px}.brand{width:135px}.top-actions{gap:8px}.room-pill{min-width:0;padding:8px 10px}.room-copy small{display:none}.room-copy strong{font-size:10px}.room-arrow{display:none}.round-button{width:36px;height:36px}.hero{padding-top:29px}.hero-title{margin-bottom:23px}.actions{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.action-card{height:clamp(180px,43vw,245px);padding-top:8px;border-radius:16px}.action-card :deep(.action-art){width:min(78%,clamp(126px,28vw,190px));max-height:65%}.action-label{padding:0 10px 17px}.action-label strong{font-size:clamp(15px,3vw,18px)}.action-label span{font-size:clamp(10px,2.3vw,13px)}.action-arrow{right:11px;bottom:10px}.featured{margin-top:30px}.game-rail{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 12px;overflow:visible;padding:0}.game-card{flex:auto}.game-name{font-size:13px}.section-heading{margin-bottom:12px}}
@media(max-height:760px) and (min-width:761px){.home{padding-bottom:18px}.hero{padding-top:clamp(12px,2.6vh,24px)}.hero-title{margin-bottom:clamp(17px,2.2vh,24px)}.featured{margin-top:clamp(20px,3vh,28px)}}
@media(max-width:420px){.home{padding:0 13px 24px}.brand{width:115px}.room-pill{padding:7px 8px;gap:7px}.room-copy strong{font-size:9px}.hero-title h1{font-size:46px}.actions{gap:9px}.action-card{height:176px;border-radius:14px}.action-label{padding:0 8px 15px}.action-label strong{font-size:14px}.action-label span{max-width:26ch;font-size:10px}.game-rail{gap:14px 9px}}
@media(prefers-reduced-motion:reduce){.action-card,.action-arrow,.game-card :deep(.art),.fade-enter-active,.fade-leave-active,.menu-enter-active,.menu-leave-active{transition:none!important;scroll-behavior:auto!important}.action-card:hover,.game-card:hover :deep(.art){transform:none}}
@media(max-height:760px) and (min-width:761px){
  .home{padding-bottom:12px}
  .home-top{height:58px}
  .hero{padding-top:8px}
  .hero-title{margin-bottom:16px}
  .hero-title h1{font-size:clamp(50px,5vw,64px);margin:6px 0 3px}
  .hero-title p{font-size:15px}
  .action-card{height:178px;padding-top:8px}
  .action-card :deep(.action-art){width:min(70%,168px);max-height:63%}
  .action-label{padding-bottom:12px}
  .action-label span{margin-top:4px;font-size:11px}
  .featured{margin-top:18px}
  .section-heading{margin-bottom:8px}
  .game-name{margin-top:6px;font-size:12px}
}
.game-rail{scroll-behavior:smooth}
.game-card{flex-basis:clamp(210px,20vw,340px)}
@media(prefers-reduced-motion:reduce){.game-rail{scroll-behavior:auto}}</style>

<style scoped>
.home{--bg:#0c1114;--ink:#f4f5f1;--muted:#a2afb5;--teal:#20d6cd;--amber:#ffbd49;position:relative;isolation:isolate;min-height:100svh;overflow-x:hidden;overflow-y:auto;padding:0 1.8vw 26px;background:radial-gradient(ellipse at 0 0,#08756d3d,transparent 33%),radial-gradient(ellipse at 100% 0,#a66d302e,transparent 30%),radial-gradient(ellipse at 50% 42%,#1a30351b,transparent 42%),var(--bg);color:var(--ink);font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.home::before,.home::after{position:absolute;z-index:-1;content:"";pointer-events:none;filter:blur(1px)}.home::before{inset:0 auto auto 0;width:38vw;height:22vh;background:linear-gradient(132deg,#18d8ce18 0 43%,transparent 43.2%);clip-path:polygon(0 0,100% 0,64% 100%,0 75%)}.home::after{inset:0 0 auto auto;width:34vw;height:25vh;background:linear-gradient(225deg,#ffbd4912 0 46%,transparent 46.3%);clip-path:polygon(100% 0,100% 100%,0 45%,20% 0)}
.home-top{height:clamp(66px,8vh,84px);display:flex;align-items:center;justify-content:space-between;position:relative;z-index:5}.brand{width:205px}.brand :deep(.brand-mark){width:44px;height:36px}.brand :deep(.brand-copy strong){font-size:26px;letter-spacing:-.035em}.top-actions{gap:12px}.player-pill{display:flex;align-items:center;justify-content:center;gap:12px;min-width:175px;padding:10px 18px;border:1px solid #455257;border-radius:999px;background:linear-gradient(135deg,#1a2429,#151c20);color:var(--ink);text-decoration:none;box-shadow:0 7px 24px #0003;transition:border-color .18s,box-shadow .18s}.player-pill svg{width:24px;height:22px;fill:#c6d7d6}.player-pill strong{font-size:17px;font-weight:750;white-space:nowrap}.player-pill:hover{border-color:#718380;box-shadow:0 8px 28px #0005}.round-button{width:42px;height:42px}.hero{padding-top:clamp(1px,1.4vh,16px)}.hero-glow{width:40vw;height:28vw;max-height:430px;top:-95px;filter:blur(82px);opacity:.19}.hero-glow.teal{left:-18vw}.hero-glow.amber{right:-20vw}.hero-title{margin-bottom:clamp(15px,2.5vh,24px)}.eyebrow{font-size:clamp(9px,.7vw,12px);font-family:ui-monospace,SFMono-Regular,Menlo,monospace}.hero-title h1{margin:5px 0 3px;font-size:clamp(48px,5vw,78px);font-weight:780;line-height:.96;letter-spacing:-.065em;text-shadow:0 8px 32px #0008}.hero-title p{color:#c2cccb;font-size:clamp(13px,1.2vw,18px);line-height:1.35}
.room-pill{display:flex;align-items:center;justify-content:center;gap:14px;width:max-content;min-width:clamp(300px,27vw,475px);max-width:min(92vw,540px);min-height:54px;margin:12px auto 0;padding:5px 22px;border:2px solid #16d5cc;border-radius:999px;background:linear-gradient(120deg,#0f272aee,#102326e6 55%,#10191df0);color:var(--ink);text-decoration:none;box-shadow:0 0 0 1px #1be3d01a,0 0 27px #17ded029,inset 0 1px #e8ffff17;transition:background .18s,box-shadow .18s,transform .18s}.room-pill:hover{background:#113136;box-shadow:0 0 0 2px #20d6cd28,0 0 34px #17ded044;transform:translateY(-1px)}.live-dot{width:8px;height:8px;flex:none;border-radius:50%;background:#8a999b;box-shadow:0 0 0 4px #aab8b322}.live-dot.connected{background:var(--teal);box-shadow:0 0 0 4px #20d6cd32,0 0 14px #20d6cdaa}.room-copy{display:flex;align-items:center;gap:15px;min-width:0}.room-copy strong{padding-right:15px;border-right:1px solid #8bc5c24f;color:#d6e3e0;font-size:clamp(12px,.95vw,16px);font-weight:550;white-space:nowrap}.room-copy b{color:#f5f8f4;font:850 clamp(18px,2vw,29px)/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;white-space:nowrap}.room-pill:not(.room-active) .room-copy b{font:700 clamp(12px,1vw,15px)/1.2 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:0}.room-arrow{margin-left:auto;color:var(--teal);font-size:20px}
.actions{gap:clamp(11px,1vw,18px);max-width:1840px}.action-card{align-items:center;height:clamp(188px,28vh,280px);padding:clamp(5px,.7vw,12px) 0 0;border-color:#39494e;border-radius:clamp(15px,1.2vw,21px);text-align:center;background:linear-gradient(147deg,#202b31 0%,#182126 60%,#141c20 100%);box-shadow:0 18px 46px #0003,inset 0 1px #ffffff0a;transition:transform .2s,border-color .2s,box-shadow .2s,background .2s}.action-card::before{position:absolute;inset:0;content:"";background:radial-gradient(ellipse at 50% 3%,#b7d4d012,transparent 62%);pointer-events:none}.action-card:hover{border-color:#7b9694;box-shadow:0 24px 54px #0006,inset 0 1px #ffffff14}.action-primary{border-color:#2b9c96;box-shadow:0 10px 38px #18d4c522,inset 0 1px #bfffff2a;background:linear-gradient(145deg,#10403f,#172e31 54%,#151f23)}.action-primary:hover{border-color:#57f1e6;box-shadow:0 0 0 2px #20d6cd31,0 19px 54px #0dd5c637}.action-card :deep(.action-art){position:relative;z-index:1;width:min(76%,clamp(124px,12vw,210px));max-height:63%;height:auto;flex:none;margin:auto auto 0;filter:drop-shadow(0 14px 20px #0006)}.action-label{z-index:1;width:100%;margin-top:auto;padding:0 clamp(10px,1.15vw,20px) clamp(13px,1.55vh,19px)}.action-label strong{font-size:clamp(16px,1.4vw,23px);font-weight:760;line-height:1.15;letter-spacing:-.032em}.action-label span{margin:6px auto 0;max-width:31ch;color:#b4c0c1;font-size:clamp(11px,.88vw,14px);line-height:1.35}.action-arrow{right:13px;bottom:10px;color:#829696;font-size:17px;transition:color .16s,transform .16s}.action-card:hover .action-arrow,.action-card:focus-visible .action-arrow{color:var(--teal);transform:translate(2px,-2px)}
.phone-join{display:grid;grid-template-columns:minmax(270px,1.3fr) minmax(390px,2fr) 128px;align-items:center;gap:clamp(18px,2.2vw,38px);width:100%;max-width:1840px;min-height:clamp(120px,17vh,164px);margin:clamp(17px,2.3vh,23px) auto 0;padding:12px clamp(16px,2vw,34px);border:1px solid #384950;border-radius:20px;background:linear-gradient(112deg,#19252b,#151e23 52%,#182328);box-shadow:0 14px 34px #0003,inset 0 1px #dff9f60b}.phone-join-lead{display:flex;align-items:center;gap:clamp(13px,1.6vw,26px);min-width:0}.phone-illustration{display:grid;place-items:center;flex:none;width:78px;height:92px;transform:rotate(-8deg)}.phone-illustration svg{width:100%;height:100%;overflow:visible;fill:#132a2d;stroke:#3ce8df;stroke-width:3.2;stroke-linejoin:round;filter:drop-shadow(0 6px 13px #0006)}.phone-illustration svg path:nth-child(2){fill:#48e4d8;stroke:none}.phone-illustration svg circle{fill:#ffbd49;stroke:#ffe3a4;stroke-width:2}.join-eyebrow{color:#79e5df;font:750 clamp(8px,.63vw,10px)/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.17em}.phone-join h2{margin:5px 0 4px;font-size:clamp(17px,1.55vw,25px);font-weight:750;line-height:1.12;letter-spacing:-.035em}.phone-join-lead p{max-width:34ch;margin:0;color:#aebabc;font-size:clamp(10px,.78vw,13px);line-height:1.4}.join-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(8px,1vw,16px);margin:0;padding:0;list-style:none}.join-steps li{display:flex;align-items:flex-start;gap:10px;min-width:0;padding-left:clamp(7px,1vw,16px);border-left:1px solid #7080846b}.join-steps li>span{display:grid;place-items:center;flex:none;width:31px;height:31px;border-radius:50%;background:linear-gradient(145deg,#74fff3,#22cfc8);color:#102225;font:850 15px ui-monospace,SFMono-Regular,Menlo,monospace;box-shadow:0 0 16px #20d6cd35}.join-steps p{margin:2px 0 0;color:#e1e7e5;font-size:clamp(9px,.72vw,12px);line-height:1.35}.join-steps b{display:block;margin-top:2px;color:var(--amber);font:850 clamp(12px,1vw,16px)/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em}.join-steps strong{font-weight:800}.join-qr-wrap{display:grid;place-items:center;min-height:94px;padding-left:clamp(10px,1.5vw,23px);border-left:1px solid #7080846b}.home-qr{width:clamp(86px,7vw,116px);height:clamp(86px,7vw,116px);padding:6px;border:2px solid #5bfbec;border-radius:12px;background:#f9fffc;box-shadow:0 0 0 4px #20d6cd18,0 0 24px #20d6cd2f}.qr-start{display:grid;place-items:center;gap:2px;width:92px;height:92px;border:1px dashed #58817f;border-radius:12px;color:#d4e6e3;text-align:center;text-decoration:none;background:#1c2b30;transition:border-color .18s,background .18s}.qr-start:hover{border-color:var(--teal);background:#193437}.qr-start span{color:var(--teal);font-size:26px;line-height:1}.qr-start small{font-size:9px;font-weight:700;line-height:1.2}
.featured{margin:clamp(19px,2.7vh,29px) auto 0}.section-heading{margin-bottom:clamp(9px,1.3vh,14px)}.section-heading h2{font-size:clamp(22px,1.8vw,29px);font-weight:760;letter-spacing:-.045em}.browse-link{font-size:clamp(11px,.82vw,13px)}.browse-link span{font-size:19px}.game-rail{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(12px,1vw,18px);overflow:visible;padding:0}.game-card{flex:auto}.game-card :deep(.art){border-radius:clamp(11px,.9vw,16px);box-shadow:0 10px 30px #0004;transition:transform .2s,border-color .2s,box-shadow .2s}.game-card:hover :deep(.art){transform:translateY(-4px);border-color:#7b9698;box-shadow:0 18px 38px #0006}.game-name{margin-top:7px;font-size:clamp(11px,.92vw,15px);font-weight:650}
.action-card:focus-visible,.game-card:focus-visible,.browse-link:focus-visible,.room-pill:focus-visible,.player-pill:focus-visible,.round-button:focus-visible{outline:3px solid var(--amber);outline-offset:3px}.modal-scrim{z-index:20;background:#080d10c9;backdrop-filter:blur(8px)}.join-modal{border-color:#3b5154;background:#172125;box-shadow:0 25px 80px #0009}.join-modal input{background:#0f171a}.join-submit{background:var(--teal);color:#102021}
@media(min-width:1500px) and (min-height:760px){.home{padding-inline:1.8vw}.home-top{height:clamp(72px,9vh,92px)}.hero{padding-top:0}.hero-title{margin-bottom:clamp(17px,2vh,24px)}.action-card{height:clamp(218px,29vh,302px)}.phone-join{min-height:clamp(130px,17vh,166px)}.featured{margin-top:clamp(20px,2.5vh,29px)}}
@media(max-width:1100px){.home{padding-inline:22px}.actions{gap:11px}.action-card{height:clamp(185px,25vw,255px);border-radius:16px}.action-card :deep(.action-art){width:min(79%,170px)}.action-label{padding-bottom:14px}.phone-join{grid-template-columns:minmax(230px,1fr) minmax(355px,1.5fr) 100px;gap:12px;padding-inline:15px}.phone-illustration{width:62px;height:76px}.join-steps{gap:5px}.join-steps li{gap:7px;padding-left:8px}.join-steps li>span{width:26px;height:26px;font-size:13px}.join-qr-wrap{padding-left:10px}.home-qr{width:86px;height:86px}.featured{margin-top:22px}}
@media(max-width:900px) and (min-width:761px){.actions{grid-template-columns:repeat(2,minmax(0,1fr))}.action-card{height:clamp(175px,24vw,220px)}.phone-join{grid-template-columns:minmax(0,1fr) 96px;gap:14px;padding:15px}.join-steps{grid-column:1/-1;grid-row:2;gap:14px}.join-steps li{gap:9px;padding-left:12px}.join-steps p{font-size:11px}.join-qr-wrap{grid-column:2;grid-row:1;padding-left:12px}.home-qr{width:84px;height:84px}.qr-start{width:84px;height:84px}.featured{margin-top:22px}.game-rail{grid-template-columns:repeat(2,minmax(0,1fr));gap:13px 12px}}
@media(max-width:760px){.home{padding:0 18px 28px}.home-top{height:66px}.brand{width:135px}.brand :deep(.brand-mark){width:38px;height:31px}.brand :deep(.brand-copy strong){font-size:21px}.top-actions{gap:8px}.player-pill{min-width:0;padding:8px 11px;gap:7px}.player-pill svg{width:19px;height:18px}.player-pill strong{font-size:12px}.round-button{width:36px;height:36px}.hero{padding-top:16px}.hero-title{margin-bottom:17px}.eyebrow{font-size:9px}.hero-title h1{font-size:clamp(44px,10vw,58px)}.hero-title p{font-size:13px}.room-pill{min-width:min(85vw,365px);min-height:48px;margin-top:10px;padding-inline:16px}.room-copy{gap:10px}.room-copy strong{padding-right:10px;font-size:10px}.room-copy b{font-size:18px}.room-pill:not(.room-active) .room-copy b{font-size:11px}.actions{grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}.action-card{height:clamp(165px,42vw,230px);padding-top:5px;border-radius:14px}.action-card :deep(.action-art){width:min(78%,clamp(106px,28vw,164px));max-height:61%}.action-label{padding:0 8px 14px}.action-label strong{font-size:clamp(14px,3.4vw,18px)}.action-label span{max-width:28ch;margin-top:4px;font-size:clamp(9px,2.25vw,12px)}.action-arrow{right:9px;bottom:8px;font-size:15px}.phone-join{grid-template-columns:1fr auto;gap:13px;margin-top:15px;padding:13px;border-radius:16px}.phone-join-lead{gap:12px}.phone-illustration{width:49px;height:59px}.phone-join h2{font-size:17px}.phone-join-lead p{font-size:10px}.join-eyebrow{font-size:8px}.join-steps{grid-column:1/-1;grid-row:2;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.join-steps li{gap:6px;padding-left:7px}.join-steps li>span{width:23px;height:23px;font-size:11px}.join-steps p{font-size:9px}.join-steps b{font-size:11px}.join-qr-wrap{grid-column:2;grid-row:1;min-height:0;padding-left:12px}.home-qr{width:75px;height:75px;padding:4px}.qr-start{width:72px;height:72px}.qr-start small{font-size:8px}.featured{margin-top:22px}.section-heading{margin-bottom:10px}.section-heading h2{font-size:23px}.browse-link{font-size:11px}.game-rail{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 10px}.game-card :deep(.art){border-radius:11px}.game-name{margin-top:6px;font-size:12px}}
@media(max-width:420px){.home{padding:0 13px 24px}.brand{width:115px}.brand :deep(.brand-mark){width:34px;height:28px}.brand :deep(.brand-copy strong){font-size:19px}.top-actions{gap:6px}.player-pill{padding:7px 9px}.player-pill strong{font-size:10px}.player-pill svg{width:17px;height:16px}.hero{padding-top:13px}.hero-title h1{font-size:44px}.actions{gap:8px}.action-card{height:166px}.action-label{padding-bottom:12px}.action-label strong{font-size:13px}.action-label span{font-size:9px}.phone-join{padding:11px;gap:10px}.phone-illustration{width:42px;height:52px}.phone-join h2{font-size:15px}.phone-join-lead p{font-size:9px}.join-steps li{gap:4px;padding-left:5px}.join-steps li>span{width:20px;height:20px;font-size:10px}.join-steps p{font-size:8px}.join-steps b{font-size:10px}.join-qr-wrap{padding-left:8px}.home-qr,.qr-start{width:66px;height:66px}.section-heading h2{font-size:21px}}
@media(max-width:360px){.join-steps{grid-template-columns:1fr;gap:8px}.join-steps li{align-items:center}.join-steps li p{margin:0}.join-steps li:nth-child(2){border-left-color:#20d6cd66}}
@media(max-height:720px) and (min-width:761px){.home{padding-bottom:12px}.home-top{height:56px}.hero{padding-top:0}.hero-title{margin-bottom:12px}.hero-title h1{font-size:clamp(46px,4.5vw,64px)}.room-pill{min-height:43px;margin-top:8px}.actions .action-card{height:clamp(162px,24vh,200px);padding-top:2px}.actions .action-card :deep(.action-art){width:min(72%,160px);max-height:58%}.action-label{padding-bottom:10px}.phone-join{min-height:107px;margin-top:13px}.phone-illustration{width:58px;height:68px}.phone-join h2{font-size:19px}.home-qr{width:82px;height:82px}.qr-start{width:74px;height:74px}.featured{margin-top:16px}.section-heading{margin-bottom:7px}.game-card :deep(.art){max-height:170px}.game-name{margin-top:5px;font-size:12px}}
@media(prefers-reduced-motion:reduce){.action-card,.action-arrow,.game-card :deep(.art),.fade-enter-active,.fade-leave-active,.menu-enter-active,.menu-leave-active,.room-pill,.player-pill,.qr-start{transition:none!important}.action-card:hover,.game-card:hover :deep(.art),.room-pill:hover{transform:none}}
</style>
