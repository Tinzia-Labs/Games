<script setup lang="ts">
import type { GameNightSnapshot } from '../../../server/utils/gameNight'
import type { TtdPublicState } from '../../../server/utils/gameNightTtd'
import { createMackAudio } from '@doot-games/games/smack-attack/audio'
import MackHand from '@doot-games/games/smack-attack/MackHand.vue'
import type { VoteBoxPublicState } from '../../../server/utils/gameNightVoteBox'
import type { BingoPublicState } from '../../../server/utils/gameNightBingo'
import GameNightJoinCard from '../../components/night/GameNightJoinCard.vue'
import GameNightVoteBox from '../../components/night/GameNightVoteBox.vue'
import GameNightBingo from '../../components/night/GameNightBingo.vue'

const route = useRoute()
const code = computed(() => String(route.params.code).toUpperCase())
const display = computed(() => route.query.display === '1')
const displayName = ref('')
const snapshot = ref<GameNightSnapshot | null>(null)
const error = ref('')
const busy = ref(false)
let pollTimer: ReturnType<typeof setTimeout> | undefined
let heartbeatTimer: ReturnType<typeof setInterval> | undefined
const tokenKey = computed(() => `tinzia-night:${code.value}${display.value ? ':display' : ''}`)
const token = ref('')
const copied = ref(false)
const ttd = computed(() => snapshot.value?.selectedGame === 'smack-attack' ? snapshot.value.state as TtdPublicState : null)
const voteBox = computed(() => snapshot.value?.selectedGame === 'votebox' ? snapshot.value.state as unknown as VoteBoxPublicState : null)
const bingo = computed(() => snapshot.value?.selectedGame === 'bingo' ? snapshot.value.state as unknown as BingoPublicState : null)
const availableGames = [
  { id: 'smack-attack', name: 'Trivia Takedown', description: 'Automated game show · Mack hosts' },
  { id: 'votebox', name: 'VoteBox', description: 'Guess together, then rate the room' },
  { id: 'bingo', name: 'Bingo', description: 'A shared caller and reconnect-safe cards' },
]
const selectedGameName = computed(() => availableGames.find(game => game.id === snapshot.value?.selectedGame)?.name ?? 'Game Night')
const joinUrl = ref('')
const remaining = ref(0)
const showAudioEnabled = ref(false)
const showAudio = createMackAudio()
let lastAudioCue = { status: '', phase: '', index: 0, effectId: '' }
let clockTimer: ReturnType<typeof setInterval> | undefined
const orderedPlayers = computed(() => [...(snapshot.value?.players.filter(player => player.role === 'player') ?? [])].sort((a, b) => b.score - a.score))
const winner = computed(() => orderedPlayers.value[0])

function enableShowAudio() {
  showAudioEnabled.value = true
  showAudio.setMuted(false)
  showAudio.setVolumes({ music: 0.2, effects: 0.65 })
  showAudio.wake()
  showAudio.play('theme')
  showAudio.startMusic('theme')
  lastAudioCue = { status: snapshot.value?.status ?? '', phase: ttd.value?.phase ?? '', index: ttd.value?.index ?? 0, effectId: ttd.value?.effect?.id ?? '' }
}

function toggleShowAudio() {
  if (showAudioEnabled.value) {
    showAudioEnabled.value = false
    showAudio.setMuted(true)
    showAudio.stopMusic()
  } else enableShowAudio()
}

function cueShowAudio() {
  const state = ttd.value
  const status = snapshot.value?.status ?? ''
  if (!display.value || !showAudioEnabled.value) return
  if (status === 'lobby' || status === 'ended') {
    showAudio.stopMusic()
    lastAudioCue = { status, phase: state?.phase ?? '', index: state?.index ?? 0, effectId: state?.effect?.id ?? '' }
    return
  }
  if (!state) return
  const current = { status, phase: state.phase, index: state.index, effectId: state.effect?.id ?? '' }
  if (current.effectId && current.effectId !== lastAudioCue.effectId && state.phase === 'question') showAudio.play('slap-room')
  if (current.phase === 'reveal' && lastAudioCue.phase !== 'reveal') {
    showAudio.play(Object.values(state.answers ?? {}).some(answer => answer.correct) ? 'correct' : 'incorrect')
  } else if (current.phase === 'opening' && lastAudioCue.phase !== 'opening') {
    showAudio.play('transition')
  } else if (current.phase === 'question' && (current.phase !== lastAudioCue.phase || current.index !== lastAudioCue.index)) {
    showAudio.play(state.kind === 'mackback' ? 'rewind' : state.kind === 'madness' ? 'finale' : 'transition')
  }
  if ((current.status === 'results' || current.phase === 'finished') && lastAudioCue.status !== 'results' && lastAudioCue.phase !== 'finished') {
    showAudio.play('winner')
    showAudio.startMusic('finale')
  } else if (current.status === 'paused' && lastAudioCue.status !== 'paused') showAudio.stopMusic()
  else if (current.status === 'playing' && lastAudioCue.status === 'paused') showAudio.startMusic('theme')
  lastAudioCue = current
}

watch(() => snapshot.value, cueShowAudio, { deep: true })

function updateClock() {
  const deadline = ttd.value?.deadline ?? voteBox.value?.deadline
  remaining.value = deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0
}

async function load() {
  if (!token.value) return
  try {
    snapshot.value = await $fetch<GameNightSnapshot>(`/api/game-night/${code.value}`, { headers: { Authorization: `Bearer ${token.value}` } })
    error.value = ''
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : 'Connection interrupted.' }
}
async function pollSnapshot() {
  await load()
  const active = snapshot.value?.status === 'playing'
  const delay = active && ttd.value?.phase === 'reveal' ? 750 : active ? 1_500 : 2_500
  pollTimer = setTimeout(pollSnapshot, delay)
}
function startConnectionTimers() {
  if (pollTimer) clearTimeout(pollTimer)
  if (heartbeatTimer) clearInterval(heartbeatTimer)
  pollTimer = setTimeout(pollSnapshot, 1_000)
  heartbeatTimer = setInterval(async () => {
    await $fetch(`/api/game-night/${code.value}/heartbeat`, { method: 'POST', headers: { Authorization: `Bearer ${token.value}` } }).catch(() => {})
  }, 5_000)
}
async function join() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const result = await $fetch<{ code: string; token: string }>('/api/game-night/join', { method: 'POST', body: { code: code.value, name: display.value ? 'TV display' : displayName.value, role: display.value ? 'display' : 'player' } })
    token.value = result.token
    localStorage.setItem(tokenKey.value, result.token)
    if (!display.value) localStorage.setItem('tinzia-active-night', code.value)
    await load()
    startConnectionTimers()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : 'Could not join that Game Night.' }
  finally { busy.value = false }
}
async function command(action: string, payload: Record<string, unknown> = {}) {
  if (!token.value) return
  busy.value = true
  error.value = ''
  try {
    await $fetch(`/api/game-night/${code.value}/commands`, { method: 'POST', headers: { Authorization: `Bearer ${token.value}` }, body: { id: newCommandId(), action, payload } })
    await load()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : 'That action could not be completed.' }
  finally { busy.value = false }
}
function answer(choice: number) { return command('answer', { choice }) }
function laySmack(playerId: string) { return command('lay-smack', { playerId }) }
function newCommandId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  return [...bytes].map((byte, index) => `${[4, 6, 8, 10].includes(index) ? '-' : ''}${byte.toString(16).padStart(2, '0')}`).join('')
}
async function leave() {
  if (!token.value || !confirm('Leave this Game Night?')) return
  busy.value = true
  try {
    await $fetch(`/api/game-night/${code.value}/leave`, { method: 'POST', headers: { Authorization: `Bearer ${token.value}` } })
    localStorage.removeItem(tokenKey.value)
    if (localStorage.getItem('tinzia-active-night') === code.value) localStorage.removeItem('tinzia-active-night')
    token.value = ''
    snapshot.value = null
    await navigateTo('/')
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : 'Could not leave this Game Night.' }
  finally { busy.value = false }
}
async function copyCode() {
  try {
    await navigator.clipboard.writeText(code.value)
    copied.value = true
    setTimeout(() => { copied.value = false }, 1500)
  } catch { error.value = 'Could not copy the room code on this browser.' }
}

onMounted(async () => {
  joinUrl.value = `${window.location.origin}/night/${code.value}`
  token.value = localStorage.getItem(tokenKey.value) ?? ''
  if (display.value && !token.value) await join()
  else if (token.value) await load()
  if (token.value) {
    await $fetch(`/api/game-night/${code.value}/heartbeat`, { method: 'POST', headers: { Authorization: `Bearer ${token.value}` } }).catch(() => {})
    startConnectionTimers()
  }
  updateClock()
  clockTimer = setInterval(updateClock, 250)
})
onBeforeUnmount(() => { if (pollTimer) clearTimeout(pollTimer); if (heartbeatTimer) clearInterval(heartbeatTimer); if (clockTimer) clearInterval(clockTimer); showAudio.stop() })
</script>

<template>
  <main class="night-room" :class="{ display, 'display-playing': display && ['playing','paused','results'].includes(snapshot?.status ?? ''), 'mobile-playing': !display && ['playing','paused','results'].includes(snapshot?.status ?? '') }">
    <header class="night-top"><NuxtLink to="/" class="back">Games by Tinzia-Labs</NuxtLink><div class="top-room-actions"><button v-if="display" class="show-audio" :aria-pressed="showAudioEnabled" @click="toggleShowAudio">{{ showAudioEnabled ? 'Mute show audio' : 'Enable show audio' }}</button><NuxtLink v-if="!display && snapshot?.viewer.isLeader" :to="`/night/${code}?display=1`" target="_blank" class="display-link">Open TV display</NuxtLink><span class="code-pill"><i /> ROOM <b>{{ code }}</b><button type="button" aria-label="Copy room code" @click="copyCode">{{ copied ? 'Copied' : 'Copy' }}</button></span></div></header>
    <section v-if="!snapshot && !display" class="join-card">
      <span class="eyebrow">YOU’RE INVITED</span><h1>Join Game Night</h1><p>Enter your name and you’ll stay in the room as everyone switches games.</p>
      <form @submit.prevent="join"><input v-model="displayName" maxlength="32" autocomplete="name" autofocus placeholder="Your name" /><button :disabled="busy || !displayName.trim()">Join room →</button></form><p v-if="error" class="error">{{ error }}</p>
    </section>
    <section v-else-if="snapshot" class="room-layout">
      <div class="room-title"><span class="eyebrow">{{ display ? 'ON THE BIG SCREEN' : snapshot.viewer.isLeader ? 'YOU’RE THE PARTY LEADER' : 'GAME NIGHT' }}</span><h1>{{ snapshot.status === 'lobby' ? 'Good games. Great company.' : snapshot.status === 'results' ? 'That’s a wrap!' : snapshot.status === 'ended' ? 'Game Night ended' : 'Game in progress' }}</h1><p>{{ snapshot.players.filter(p => p.role === 'player' && p.connected).length }} players connected · Room {{ code }}</p><button v-if="!display" class="leave-room" :disabled="busy" @click="leave">Leave Game Night</button></div>
      <div class="columns" :class="{ 'in-game': display && ['playing','paused','results'].includes(snapshot.status) }">
        <section v-if="!display || !['playing','paused','results'].includes(snapshot.status)" class="panel players"><h2>Players <span>{{ snapshot.players.filter(p => p.role === 'player' && p.connected).length }}</span></h2><ul><li v-for="player in snapshot.players.filter(p => p.role === 'player')" :key="player.id"><i :class="{ off: !player.connected }"/><b>{{ player.name }}</b><em v-if="player.isLeader">PARTY LEADER</em><button v-if="snapshot.viewer.isLeader && !player.isLeader" @click="command('transfer-leadership', { playerId: player.id })">Make leader</button></li></ul></section>
        <section v-if="ttd && ['playing','paused','results'].includes(snapshot.status)" class="panel gameplay" :class="[`phase-${ttd.phase}`, `kind-${ttd.kind ?? 'done'}`]">
          <header class="game-hud"><span>TRIVIA TAKEDOWN</span><b v-if="snapshot.status === 'paused'" class="paused-label">PAUSED</b><b v-else-if="snapshot.status === 'playing' && ttd.phase === 'question'" class="clock">{{ remaining }}</b><span v-if="ttd.phase === 'opening'">TONIGHT’S SHOW</span><span v-else-if="ttd.kind === 'classic'">QUESTION {{ ttd.index }}</span><span v-else-if="ttd.kind === 'mackback'">MACKBACK</span><span v-else-if="ttd.kind === 'madness'">MACK MADNESS</span><span v-else>FINAL SCORES</span></header>
          <div v-if="snapshot.status === 'results' || ttd.phase === 'finished'" class="finale"><span class="eyebrow">THE WINNER</span><div class="winner-name">{{ winner?.name ?? 'Everybody wins' }}</div><p>Against all reasonable expectations, the scores are in.</p></div>
          <TransitionGroup v-if="ttd.phase === 'finished'" name="score-transfer" tag="footer" class="scoreboard final-scoreboard"><div v-for="(player, index) in orderedPlayers" :key="`${player.id}-${player.score}`" :class="{ leading: index === 0 }"><b>{{ player.name }}</b><span>{{ player.score.toLocaleString() }}</span></div></TransitionGroup>
          <section v-if="ttd.phase === 'finished' && ttd.review?.length" class="episode-review" aria-label="Trivia Takedown episode review">
            <header class="review-heading"><span class="eyebrow">EPISODE REPLAY</span><h2>Every question. Every answer.</h2><p>{{ ttd.review.length }} rounds from the show, with the room’s picks and Mack’s verdict.</p></header>
            <details v-for="round in ttd.review" :key="round.round" class="review-round">
              <summary>
                <span class="review-round-number">{{ String(round.round).padStart(2, '0') }}</span>
                <span class="review-kind" :class="`review-kind-${round.kind}`">{{ round.kind === 'classic' ? 'QUESTION' : round.kind === 'mackback' ? 'MACKBACK' : 'MACK MADNESS' }}</span>
                <span class="review-summary-copy"><b>{{ round.category }}</b><strong>{{ round.item ? `${round.prompt} ${round.item}` : round.prompt }}</strong></span>
                <span class="review-round-result">{{ Object.values(round.answers).filter(answer => answer.correct).length }} correct</span>
              </summary>
              <div class="review-detail">
                <p v-if="round.item" class="review-item">{{ round.item }}</p>
                <ol class="review-choices">
                  <li v-for="(choice, index) in round.choices" :key="`${round.round}-${index}`" :class="{ 'review-choice-correct': index === round.correct }"><span>{{ String.fromCharCode(65 + index) }}</span>{{ choice }}<b v-if="index === round.correct">CORRECT</b></li>
                </ol>
                <p class="review-explanation">{{ round.explanation }}</p>
                <div class="review-player-answers">
                  <div v-for="player in snapshot.players.filter(p => p.role === 'player')" :key="player.id" :class="{ 'review-player-correct': round.answers[player.id]?.correct, 'review-player-wrong': round.answers[player.id] && !round.answers[player.id]?.correct }">
                    <b>{{ player.name }}</b>
                    <span v-if="round.answers[player.id]">{{ round.choices[round.answers[player.id]!.choice] }}</span>
                    <span v-else class="review-no-answer">No answer</span>
                    <strong v-if="round.answers[player.id]">{{ round.answers[player.id]!.points > 0 ? '+' : '' }}{{ round.answers[player.id]!.points.toLocaleString() }} pts</strong>
                  </div>
                </div>
              </div>
            </details>
          </section>
          <div v-else-if="ttd.phase === 'opening'" class="opening-sequence"><div class="opening-hand"><MackHand /></div><span class="opening-kicker">GAMES BY TINZIA-LABS PRESENTS</span><h2>TRIVIA <b>TAKEDOWN</b></h2><div class="opening-rule"><i/><i/><i/></div><p>Mack hosts from off-camera. He says the camera gets nervous around him.</p><span class="opening-note">{{ ttd.total }} rounds · one scoreboard · no alibis</span></div>
          <div v-else class="question-view">
            <span class="category">{{ ttd.category }}</span><span v-if="ttd.item" class="madness-item">{{ ttd.item }}</span><h2 :key="`${ttd.index}-${ttd.phase}`" class="question-prompt" :class="`question-in-${Math.min(ttd.index, 10)}`">{{ ttd.prompt }}</h2>
            <div class="answers-grid"><template v-for="(choice, index) in ttd.choices ?? []" :key="`${ttd.index}-${index}`"><button v-if="snapshot.status === 'playing' && snapshot.viewer.role === 'player' && ttd.eligible && ttd.phase === 'question' && !ttd.submitted" class="answer-choice" @click="answer(index)"><kbd>{{ String.fromCharCode(65 + index) }}</kbd>{{ choice }}</button><div v-else class="answer-choice" :class="{ correct: ttd.phase === 'reveal' && ttd.correct === index, wrong: ttd.phase === 'reveal' && ttd.answers?.[snapshot.viewer.id]?.choice === index && ttd.correct !== index, chosen: ttd.answers?.[snapshot.viewer.id]?.choice === index }"><kbd>{{ String.fromCharCode(65 + index) }}</kbd>{{ choice }}<b v-if="ttd.phase === 'reveal' && ttd.correct === index">✓</b><b v-else-if="ttd.phase === 'reveal' && ttd.answers?.[snapshot.viewer.id]?.choice === index">×</b></div></template></div>
            <p v-if="ttd.phase === 'question' && ttd.submitted" class="locked">Answer locked. Mack is judging the rest of the room.</p><p v-if="ttd.phase === 'question' && snapshot.viewer.role === 'display'" class="locked">Players, lock in your answers on your phones.</p>
            <p v-if="ttd.phase === 'question' && snapshot.viewer.role === 'player' && !ttd.eligible" class="locked">You’re in the room. Catch the next game to play.</p>
            <div v-if="ttd.phase === 'reveal'" class="explanation"><p>{{ ttd.explanation }}</p><ul><li v-for="player in orderedPlayers" :key="player.id">{{ player.name }} <b>{{ ttd.answers?.[player.id]?.points ?? 0 }} pts</b></li></ul></div>
            <div v-if="ttd.phase === 'question' && snapshot.viewer.role === 'player' && ttd.eligible && !ttd.smacked?.includes(snapshot.viewer.id)" class="sabotage"><span>Lay the S’Mack once this game</span><button v-for="player in snapshot.players.filter(p => p.role === 'player' && p.id !== snapshot!.viewer.id && ttd!.eligible)" :key="player.id" @click="laySmack(player.id)">🖐 {{ player.name }}</button></div>
            <div v-if="ttd.effect && ttd.phase === 'question'" :key="ttd.effect.id" class="impact-hand"><MackHand /></div>
          </div>
          <TransitionGroup v-if="ttd.phase !== 'finished'" name="score-transfer" tag="footer" class="scoreboard"><div v-for="(player, index) in orderedPlayers" :key="`${player.id}-${player.score}`" :class="{ leading: index === 0 }"><b>{{ player.name }}</b><span>{{ player.score.toLocaleString() }}</span></div></TransitionGroup>
          <div v-if="snapshot.viewer.isLeader && !display" class="game-controls"><button v-if="snapshot.status === 'playing'" @click="command('pause')">Pause</button><button v-if="snapshot.status === 'paused'" @click="command('resume')">Resume</button><button v-if="snapshot.status === 'playing' || snapshot.status === 'paused'" @click="command('end')">End game</button><button v-if="snapshot.status === 'results'" class="primary" @click="command('return-to-lobby')">Return to Game Night</button></div>
        </section>
        <GameNightVoteBox v-else-if="voteBox && ['playing','paused','results'].includes(snapshot.status)" :state="voteBox" :status="snapshot.status" :players="orderedPlayers" :viewer-id="snapshot.viewer.id" :viewer-role="snapshot.viewer.role" :is-leader="snapshot.viewer.isLeader" :busy="busy" :remaining="remaining" @command="command" />
        <GameNightBingo v-else-if="bingo && ['playing','results'].includes(snapshot.status)" :state="bingo" :status="snapshot.status" :players="orderedPlayers" :viewer-role="snapshot.viewer.role" :is-leader="snapshot.viewer.isLeader" :busy="busy" @command="command" />
        <section v-else-if="snapshot.viewer.isLeader && !display && snapshot.status === 'lobby'" class="panel selection"><h2>Choose a game</h2><button v-for="game in availableGames" :key="game.id" class="selected-game" :class="{ selected: snapshot.selectedGame === game.id }" @click="command('select-game', { gameId: game.id })"><span><b>{{ game.name }}</b><small>{{ game.description }}</small></span><span>{{ snapshot.selectedGame === game.id ? 'Selected' : 'Select' }}</span></button><p v-if="snapshot.selectedGame === 'smack-attack'" class="engine-note">You’ll play as a normal contestant. The server runs the questions, timer, answers, scoring, MackBack and Mack Madness.</p><p v-else-if="snapshot.selectedGame === 'votebox'" class="engine-note">The server owns each guess, rating, answer reveal and point. Everyone joins from the same persistent room.</p><p v-else-if="snapshot.selectedGame === 'bingo'" class="engine-note">Players get their own reconnect-safe card. The Party Leader calls items from their phone, and the server verifies the first Bingo.</p><button v-if="snapshot.selectedGame" class="start-game" :disabled="busy || snapshot.players.filter(p => p.role === 'player' && p.connected).length < 2" @click="command('start')">Start {{ selectedGameName }} <span>→</span></button><p v-if="snapshot.selectedGame && snapshot.players.filter(p => p.role === 'player' && p.connected).length < 2" class="engine-note">At least two connected players are needed to start.</p><GameNightJoinCard :code="code" :join-url="joinUrl" :game-name="selectedGameName" compact /></section>
        <section v-else class="panel display-panel"><GameNightJoinCard :code="code" :join-url="joinUrl" :game-name="snapshot.selectedGame === 'smack-attack' ? 'Trivia Takedown' : 'Game Night'"/><NuxtLink v-if="display" :to="`/night/${code}`">Join as a player</NuxtLink></section>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </section>
    <section v-else-if="display" class="display-wait"><span class="eyebrow">CONNECTING TV DISPLAY</span><p v-if="error">{{ error }}</p></section>
  </main>
</template>

<style scoped>
.columns.in-game{grid-template-columns:minmax(0,1fr);max-width:1220px;margin-inline:auto}
.display-playing .room-layout{margin-top:1.5vh}
.display-playing .room-title{margin-bottom:14px}
.display-playing .room-title h1,.display-playing .room-title p{display:none}
@media(min-width:1100px){.display-playing .gameplay{min-height:clamp(530px,calc(100vh - 340px),760px)}}
@media(max-width:760px){.mobile-playing .room-layout{margin:8px auto}.mobile-playing .room-title{margin-bottom:12px}.mobile-playing .room-title h1{font-size:27px}.mobile-playing .room-title p{display:none}.mobile-playing .columns:not(.in-game) .players{display:none}}
.night-room{--teal:#20d6cd;min-height:100vh;padding:0 4vw 50px;background:#101518;color:#f1f4f1}.night-top{height:76px;display:flex;align-items:center;justify-content:space-between}.back{color:#b9c4c5;text-decoration:none;font:700 14px var(--font-display,system-ui)}.code-pill{display:flex;align-items:center;gap:9px;padding:9px 13px;border:1px solid #3c5052;border-radius:999px;background:#172226;color:#aab7b8;font:600 10px var(--font-mono,monospace);letter-spacing:.1em}.code-pill i,.players li>i{width:8px;height:8px;border-radius:50%;background:#20d6cd;box-shadow:0 0 0 4px #20d6cd20}.code-pill b{color:#fff;font-size:15px;letter-spacing:.14em}.code-pill button{border:0;background:none;color:var(--teal);font-size:11px;cursor:pointer}.join-card{width:min(100%,470px);margin:12vh auto 0;padding:34px;border:1px solid #37494d;border-radius:18px;background:#182226}.eyebrow{color:var(--teal);font:700 10px var(--font-mono,monospace);letter-spacing:.18em}.join-card h1,.room-title h1{margin:9px 0 5px;font:800 clamp(31px,4vw,50px)/1.05 var(--font-display,system-ui);letter-spacing:-.05em}.join-card p,.room-title p{color:#a5b2b5;line-height:1.5}.join-card form{display:flex;gap:8px;margin-top:19px}.join-card input{flex:1;min-width:0;height:49px;padding:0 13px;border:1px solid #46585b;border-radius:9px;background:#101719;color:white;font-size:15px}.join-card button{padding:0 17px;border:0;border-radius:9px;background:var(--teal);color:#102020;font-weight:800;white-space:nowrap}.room-layout{max-width:1380px;margin:5vh auto}.room-title{text-align:center;margin-bottom:32px}.room-title p{margin:8px 0}.columns{display:grid;grid-template-columns:minmax(270px,.8fr) minmax(400px,1.35fr);gap:18px}.panel{padding:22px;border:1px solid #34464b;border-radius:16px;background:linear-gradient(150deg,#1c292e,#171f23)}.panel h2{margin:0 0 17px;font:800 18px var(--font-display,system-ui)}.panel h2 span{margin-left:5px;color:var(--teal)}.players ul{list-style:none;padding:0;margin:0}.players li{display:flex;align-items:center;gap:10px;min-height:43px;border-top:1px solid #2c3a3e}.players li>i{width:7px;height:7px;flex:none}.players li>i.off{background:#778487;box-shadow:none}.players li b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.players li em{margin-left:auto;color:var(--teal);font:700 8px var(--font-mono,monospace);letter-spacing:.08em;font-style:normal}.players li button{margin-left:auto;border:0;background:none;color:#aab9ba;font-size:10px;cursor:pointer}.game-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.game-list button{display:flex;justify-content:space-between;gap:8px;align-items:center;min-height:48px;padding:9px 11px;border:1px solid #384a4e;border-radius:9px;background:#141d20;color:#e6eceb;text-align:left;cursor:pointer}.game-list button span{color:#9aa9ab;font-size:10px}.game-list button.selected{border-color:var(--teal);background:#173638}.game-list button.selected span{color:var(--teal)}.engine-note{margin:16px 0 0;color:#9ba9ab;font-size:12px;line-height:1.5}.display-panel{display:grid;place-content:center;text-align:center;min-height:260px}.display-panel p{max-width:420px;color:#a6b3b5;line-height:1.6}.display-panel a{color:var(--teal)}.screen-icon{font-size:36px;color:var(--teal)}.error{color:#ff8278;font-size:13px}.display-wait{display:grid;place-content:center;min-height:65vh;text-align:center}.display .room-layout{margin-top:8vh}.display .room-title h1{font-size:clamp(42px,6vw,72px)}.display .code-pill{font-size:13px}.display .code-pill b{font-size:22px}@media(max-width:760px){.night-room{padding:0 16px 30px}.night-top{height:65px}.code-pill{gap:6px;padding:8px}.columns{grid-template-columns:1fr}.game-list{grid-template-columns:1fr}.room-layout{margin:35px auto}.room-title{margin-bottom:20px}.join-card{margin-top:8vh;padding:25px}.join-card form{flex-direction:column}.join-card button{height:47px}}
.leave-room{margin-top:5px;border:0;background:none;color:#93a3a5;text-decoration:underline;text-underline-offset:3px;font-size:12px;cursor:pointer}
.top-room-actions{display:flex;align-items:center;gap:12px}.show-audio{padding:8px 11px;border:1px solid #20d6cd;border-radius:8px;background:#173638;color:#dcfffa;font-size:12px;font-weight:800;cursor:pointer}.show-audio[aria-pressed="true"]{border-color:#ffb83d;background:#332719;color:#ffcf79}.display-link{color:#a8c4c3;font-size:12px;text-decoration:none}.display-link:hover{color:var(--teal)}
.paused-label{padding:8px 11px;border:1px solid #ffd078;border-radius:8px;color:#ffd078;font:800 11px var(--font-mono,monospace);letter-spacing:.12em}
.selected-game{display:flex;align-items:center;justify-content:space-between;width:100%;padding:15px;border:1px solid #20d6cd;border-radius:10px;background:#173638;color:#f1f4f1;text-align:left;cursor:pointer}.selected-game span:first-child{display:grid;gap:4px}.selected-game small{color:#aab7b8}.selected-game>span:last-child{color:var(--teal);font-size:12px}.start-game{display:flex;justify-content:space-between;align-items:center;width:100%;margin-top:16px;padding:16px;border:0;border-radius:10px;background:#ffb83d;color:#171b1e;font-weight:850;font-size:15px;cursor:pointer}.start-game:disabled{opacity:.45;cursor:not-allowed}.gameplay{position:relative;overflow:hidden;min-height:530px;display:flex;flex-direction:column}.game-hud{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:12px;border-bottom:1px solid #ffffff18;color:#b2c2c2;font:700 10px var(--font-mono,monospace);letter-spacing:.13em}.game-hud span:first-child{color:var(--teal)}.clock{display:grid;place-items:center;width:42px;height:42px;border:2px solid #ffb83d;border-radius:50%;color:#fff;font:900 18px var(--font-display,system-ui)}.question-view{position:relative;display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:13px;padding:25px 8px;text-align:center}.category{color:var(--teal);font:700 10px var(--font-mono,monospace);letter-spacing:.18em}.question-view h2{max-width:36ch;margin:0;font:800 clamp(22px,3vw,34px)/1.12 var(--font-display,system-ui);letter-spacing:-.03em}.madness-item{font:900 clamp(28px,4vw,46px) var(--font-display,system-ui);color:#ffb83d}.answers-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px;width:min(700px,100%);margin-top:10px}.answer-choice{display:flex;align-items:center;gap:10px;min-height:59px;padding:11px;border:1px solid #405256;border-radius:10px;background:#11191c;color:#f2f3ef;text-align:left;font-weight:750;line-height:1.3}.answer-choice button{cursor:pointer}.answer-choice kbd{display:grid;place-items:center;flex:none;width:27px;height:27px;border-radius:50%;background:#ffffff1a;color:var(--teal);font:800 12px var(--font-mono,monospace)}button.answer-choice:hover,button.answer-choice:focus-visible{border-color:var(--teal);background:#173638;outline:2px solid #20d6cd55;outline-offset:1px}.answer-choice.correct{border-color:#61dfa0;background:#174532}.answer-choice.chosen{box-shadow:inset 0 0 0 2px #ffb83d}.answer-choice>b{margin-left:auto;color:#74eeaa}.locked{margin:0;color:#b5c2c3;font-size:13px}.explanation{width:min(650px,100%);margin-top:7px;color:#d8e0df;font-size:13px;line-height:1.45}.explanation p{margin:0}.explanation ul{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;padding:0;list-style:none}.explanation li{padding:6px 9px;border:1px solid #ffffff24;border-radius:8px}.explanation li b{margin-left:5px;color:#ffb83d}.sabotage{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:7px;margin-top:7px;color:#aebabc;font-size:10px}.sabotage button{padding:6px 8px;border:1px solid #7d5554;border-radius:20px;background:#362323;color:#ffbc9b;font-size:10px;cursor:pointer}.opening-sequence{position:relative;flex:1;min-height:430px;display:grid;align-content:center;justify-items:center;gap:clamp(14px,2vw,24px);overflow:hidden;padding:36px 20px;text-align:center;background:radial-gradient(ellipse at 50% 52%,#18565366,transparent 46%),linear-gradient(145deg,#182226,#101719)}.opening-sequence:before,.opening-sequence:after{position:absolute;top:50%;width:32%;height:1px;background:linear-gradient(90deg,transparent,#20d6cd66,transparent);content:""}.opening-sequence:before{left:0}.opening-sequence:after{right:0}.opening-kicker{color:#20d6cd;font:800 11px var(--font-mono,monospace);letter-spacing:.22em}.opening-sequence h2{margin:0;color:#f1f4f1;font:950 clamp(42px,8vw,90px)/.92 var(--font-display,system-ui);letter-spacing:-.065em;text-shadow:0 8px 0 #0005;animation:opening-title .55s cubic-bezier(.2,.8,.2,1) both}.opening-sequence h2 b{display:block;color:#ffb83d}.opening-rule{display:flex;align-items:center;gap:7px}.opening-rule i{width:7px;height:7px;border-radius:50%;background:#20d6cd;box-shadow:0 0 18px #20d6cd88}.opening-rule i:nth-child(2){width:34px;height:3px;border-radius:2px;background:#ffb83d}.opening-sequence p{max-width:48ch;margin:0;color:#b4c0c1;font-size:clamp(14px,1.6vw,18px);line-height:1.5}.opening-note{color:#ffcf79;font:700 10px var(--font-mono,monospace);letter-spacing:.12em;text-transform:uppercase}@keyframes opening-title{from{opacity:0;transform:translateY(20px) scale(.96)}to{opacity:1;transform:none}}.impact-hand{position:absolute;top:16%;left:45%;z-index:2;pointer-events:none;animation:hand-smack .95s cubic-bezier(.2,.8,.2,1) both}.impact-hand :deep(.mack-hand){width:min(180px,36vw);filter:drop-shadow(0 10px 0 #102a2b)}.impact-hand :deep(.hand-fill){fill:#ffb83d;stroke:#101719}.impact-hand :deep(.hand-shadow){fill:#b96d21;stroke:#101719}.impact-hand :deep(.crease){stroke:#d88e31}.impact-hand :deep(.cuff){fill:#20d6cd;stroke:#101719}.impact-hand :deep(.cuff-stripe){stroke:#e5fffb}@keyframes hand-smack{0%{opacity:0;transform:translateY(-220%) rotate(-30deg) scale(1.3)}25%{opacity:1}65%{opacity:1;transform:translateY(0) rotate(6deg) scale(.9,1.12)}100%{opacity:0;transform:translateY(10px) rotate(0) scale(.72)}}.scoreboard{display:flex;gap:7px;overflow-x:auto;padding:11px 0 1px;border-top:1px solid #ffffff18}.scoreboard div{display:grid;gap:3px;min-width:85px;padding:7px 9px;border:1px solid #35464a;border-radius:8px;background:#121a1d}.scoreboard b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#bec9ca;font-size:10px}.scoreboard span{color:#fff;font:800 15px var(--font-mono,monospace)}.scoreboard .leading{border-color:#ffb83d}.scoreboard .leading span{color:#ffca64}.game-controls{display:flex;justify-content:center;gap:8px;margin-top:9px}.game-controls button{padding:9px 12px;border:1px solid #46565a;border-radius:8px;background:#222f33;color:#e7efee;font-weight:700;cursor:pointer}.game-controls button.primary{border:0;background:#20d6cd;color:#102020}.finale{display:grid;place-content:center;flex:1;text-align:center}.finale .winner-name{margin-top:10px;color:#ffbd4a;font:900 clamp(35px,5vw,62px) var(--font-display,system-ui)}.finale p{color:#bac5c5}.join-qr{margin:0 auto}.display-panel{gap:8px}.display-panel h2{margin:8px 0 0}.display-panel p{margin:0}.gameplay.phase-reveal .question-view h2{animation:reveal-in .45s ease-out}@keyframes reveal-in{from{opacity:.3;transform:translateY(8px)}to{opacity:1;transform:none}}@media(max-width:760px){.gameplay{min-height:570px;padding:16px}.answers-grid{grid-template-columns:1fr;gap:7px}.answer-choice{min-height:52px}.scoreboard div{min-width:75px}.game-controls{flex-wrap:wrap}.game-hud{letter-spacing:.08em}}@media(prefers-reduced-motion:reduce){.impact-hand{display:none}.gameplay *{animation:none!important;transition:none!important}}
.final-scoreboard{margin:4px 0 14px;border-top:0;border-bottom:1px solid #ffffff18;padding-top:0;padding-bottom:14px}
.episode-review{display:grid;gap:8px;width:100%;margin:8px auto 12px}
.review-heading{display:grid;gap:5px;padding:2px 0 8px}
.review-heading h2{margin:0;color:#f1f4f1;font:850 clamp(20px,2.6vw,30px)/1.1 var(--font-display,system-ui);letter-spacing:-.035em}
.review-heading p{margin:0;color:#aebabc;font-size:12px;line-height:1.45}
.review-round{overflow:hidden;border:1px solid #34474a;border-radius:10px;background:#11191c}
.review-round[open]{border-color:#526467;background:#141e21}
.review-round summary{display:grid;grid-template-columns:38px auto minmax(0,1fr) auto;align-items:center;gap:10px;min-height:60px;padding:9px 12px;cursor:pointer;list-style:none}
.review-round summary::-webkit-details-marker{display:none}
.review-round summary:focus-visible{outline:2px solid var(--teal);outline-offset:-2px}
.review-round-number{color:#ffbd4a;font:850 16px var(--font-mono,monospace)}
.review-kind{padding:5px 7px;border:1px solid #35474a;border-radius:20px;color:#b5c3c4;font:800 8px var(--font-mono,monospace);letter-spacing:.08em;white-space:nowrap}
.review-kind-mackback{border-color:#625233;color:#ffcf79}
.review-kind-madness{border-color:#5e4142;color:#ffb69f}
.review-summary-copy{display:grid;gap:3px;min-width:0}
.review-summary-copy b{color:var(--teal);font:800 8px var(--font-mono,monospace);letter-spacing:.1em;text-transform:uppercase}
.review-summary-copy strong{overflow:hidden;color:#ecf1ef;font-size:12px;line-height:1.3;text-overflow:ellipsis}
.review-round-result{color:#b7c4c4;font-size:10px;white-space:nowrap}
.review-detail{display:grid;gap:10px;padding:0 12px 13px 60px}
.review-item{margin:0;color:#ffca68;font:850 clamp(18px,3vw,28px)/1.15 var(--font-display,system-ui)}
.review-choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:0;padding:0;list-style:none}
.review-choices li{display:flex;align-items:center;gap:8px;min-width:0;padding:8px 9px;border:1px solid #344347;border-radius:8px;color:#b9c5c5;font-size:11px;line-height:1.3}
.review-choices li>span{display:grid;place-items:center;flex:none;width:20px;height:20px;border-radius:50%;background:#ffffff12;color:#93a4a5;font:800 9px var(--font-mono,monospace)}
.review-choices li>b{margin-left:auto;color:#7eebb0;font:800 8px var(--font-mono,monospace);white-space:nowrap}
.review-choices .review-choice-correct{border-color:#3a7659;background:#16382b;color:#e0f5e8}
.review-choices .review-choice-correct>span{background:#20563d;color:#a6f0c4}
.review-explanation{margin:0;color:#bbc8c8;font-size:11px;line-height:1.5}
.review-player-answers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
.review-player-answers>div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 8px;padding:7px 8px;border:1px solid #35474a;border-radius:7px;background:#0e171a}
.review-player-answers>div>b{overflow:hidden;color:#dce4e2;font-size:10px;text-overflow:ellipsis;white-space:nowrap}
.review-player-answers>div>span{grid-column:1;color:#aab8b8;font-size:9px;line-height:1.3}
.review-player-answers>div>strong{grid-column:2;grid-row:1/3;align-self:center;color:#ffca68;font:800 10px var(--font-mono,monospace);white-space:nowrap}
.review-player-answers>div.review-player-correct{border-color:#356949}
.review-player-answers>div.review-player-wrong>strong{color:#ffae98}
.review-player-answers>div>span.review-no-answer{color:#89999a;font-style:italic}
@media(max-width:760px){.review-round summary{grid-template-columns:30px auto minmax(0,1fr);gap:7px;padding:9px}.review-round-result{grid-column:3;grid-row:2}.review-detail{padding:0 9px 10px}.review-choices,.review-player-answers{grid-template-columns:1fr}.review-player-answers>div{grid-template-columns:minmax(0,1fr) auto}}
/* TV show polish: dramatic light, larger type, and a clear score-transfer beat. */
.display-playing .room-layout{max-width:1760px;margin:1.2vh auto}
.display-playing .columns.in-game{max-width:1760px}
.display-playing .gameplay{min-height:clamp(560px,calc(100vh - 155px),980px);padding:clamp(24px,3.2vw,52px);border-color:#456366;background:radial-gradient(ellipse at 50% 0%,#1b514e 0,#18282c 40%,#11191d 78%);box-shadow:0 24px 80px #0008,inset 0 1px #ffffff14}
.display-playing .gameplay:before,.display-playing .gameplay:after{position:absolute;z-index:0;pointer-events:none;content:""}
.display-playing .gameplay:before{inset:0;background:radial-gradient(ellipse at 50% 24%,#20d6cd15,transparent 44%),linear-gradient(115deg,transparent 34%,#c1fff00b 49%,transparent 62%);animation:tv-light-sweep 8s ease-in-out infinite alternate}
.display-playing .gameplay:after{inset:12px;border:1px solid #ffffff13;border-radius:11px;box-shadow:inset 0 0 90px #0003}
.display-playing .game-hud,.display-playing .question-view,.display-playing .opening-sequence,.display-playing .scoreboard,.display-playing .finale,.display-playing .episode-review{position:relative;z-index:1}
.game-hud{padding-bottom:17px;font-size:12px}.game-hud span:first-child{color:#ffbf4e;text-shadow:0 0 18px #ffbf4e66}
.clock{box-shadow:0 0 20px #ffb83d25,inset 0 0 10px #ffb83d14}
.question-view{gap:clamp(13px,2vw,23px)}
.question-view h2.question-prompt{max-width:30ch;font-size:clamp(30px,4.2vw,62px);line-height:1.05;letter-spacing:-.045em;text-wrap:balance;text-shadow:0 3px 18px #0007}
.question-in-1{animation:question-drop .55s cubic-bezier(.2,.8,.25,1) both}.question-in-2{animation:question-pop .52s cubic-bezier(.15,.85,.25,1) both}.question-in-3{animation:question-flip .55s cubic-bezier(.2,.7,.2,1) both}.question-in-4{animation:question-left .48s cubic-bezier(.2,.8,.2,1) both}.question-in-5{animation:question-right .48s cubic-bezier(.2,.8,.2,1) both}.question-in-6{animation:question-focus .62s ease-out both}.question-in-7{animation:question-rise .55s cubic-bezier(.2,.8,.2,1) both}.question-in-8{animation:question-stretch .55s cubic-bezier(.2,.8,.2,1) both}.question-in-9{animation:question-tilt .5s cubic-bezier(.2,.8,.2,1) both}.question-in-10{animation:question-finale .65s cubic-bezier(.15,.9,.2,1) both}
.answers-grid{width:min(1060px,100%);gap:12px;margin-top:18px}
.answer-choice{position:relative;min-height:76px;padding:17px;border-radius:13px;background:linear-gradient(145deg,#172427,#11191c);box-shadow:0 5px 0 #081012,inset 0 1px #ffffff0c;font-size:clamp(16px,1.7vw,22px);transition:transform .2s,border-color .2s,background .2s,box-shadow .2s}
.answer-choice kbd{width:34px;height:34px;background:#19383a;color:#44e0d0;font-size:14px;box-shadow:inset 0 0 0 1px #20d6cd45}
.answer-choice.correct{border-color:#54d99b;background:linear-gradient(140deg,#174b3d,#12362e);box-shadow:0 0 30px #43d99029,inset 0 0 0 1px #69e9a44a;animation:answer-correct .5s ease-out both}
.answer-choice.correct kbd{background:#42d893;color:#10241c}
.answer-choice.wrong{border-color:#e47768;background:linear-gradient(140deg,#4b2825,#2b1c1d);animation:answer-wrong .36s ease-out both}
.answer-choice.wrong kbd{background:#e47768;color:#2d1716}
.gameplay.phase-reveal .explanation{width:min(820px,100%);padding:14px 18px;border:1px solid #ffffff20;border-radius:12px;background:#0c1416d9;box-shadow:0 14px 38px #0005;font-size:clamp(14px,1.3vw,18px)}
.gameplay.phase-reveal .explanation>p{color:#fff4d8}
.scoreboard{gap:9px;padding-top:15px}.scoreboard div{min-width:120px;padding:9px 12px;border-radius:10px;background:linear-gradient(145deg,#182427,#10181a);box-shadow:0 4px 0 #090f10}
.scoreboard b{font-size:12px}.scoreboard span{font-size:17px;color:#f4eee0}
.scoreboard .leading{border-color:#ffb83d;box-shadow:0 4px 0 #322817,0 0 16px #ffb83d23}.scoreboard .leading b{color:#ffcf79}
.score-transfer-enter-active,.score-transfer-leave-active,.score-transfer-move{transition:transform .48s cubic-bezier(.2,.8,.2,1),opacity .35s ease}
.score-transfer-enter-from{opacity:0;transform:translateY(18px) scale(.9)}.score-transfer-leave-to{opacity:0;transform:translateY(-10px) scale(.94)}.score-transfer-enter-active span{animation:score-transfer-pulse .65s ease-out}
.opening-sequence{isolation:isolate;border:1px solid #ffffff18;border-radius:16px;box-shadow:0 22px 55px #0007,inset 0 1px #ffffff12}
.opening-sequence h2{font-size:clamp(54px,10vw,132px);text-shadow:0 5px 0 #091011,0 0 36px #20d6cd33}
.opening-hand{position:absolute;right:8%;top:6%;z-index:-1;opacity:.75;animation:intro-hand 1.1s cubic-bezier(.15,.8,.25,1) both}
.opening-hand :deep(.mack-hand){width:min(260px,28vw);transform:rotate(20deg);filter:drop-shadow(0 15px 0 #061515) drop-shadow(0 0 30px #20d6cd44)}
.finale{isolation:isolate;overflow:hidden;min-height:250px;border:1px solid #ffffff1b;border-radius:18px;background:radial-gradient(ellipse at 50% 50%,#24514c,#142226 68%);box-shadow:0 22px 60px #0006}
.finale:after{position:absolute;inset:-70%;z-index:-1;background:conic-gradient(from 20deg,transparent,#ffb83f16,transparent,#20d6cd12,transparent);content:"";animation:finale-rays 12s linear infinite}
.finale .winner-name{color:#ffca66;text-shadow:0 4px #503b17,0 0 30px #ffb83f55;animation:winner-arrive .8s cubic-bezier(.15,.85,.2,1) both}
.final-scoreboard{justify-content:center;flex-wrap:wrap;margin-top:18px;padding:16px;border:1px solid #ffffff16;border-radius:14px;background:#101719bb}.final-scoreboard div{min-width:140px}
.impact-hand{top:12%;left:calc(50% - 135px);filter:drop-shadow(0 16px 0 #051312);animation:hand-smack .95s cubic-bezier(.2,.8,.2,1) both}
.impact-hand :deep(.mack-hand){width:min(280px,40vw);filter:drop-shadow(0 15px 0 #071514) drop-shadow(0 0 25px #20d6cd66)}
.scoreboard~.game-controls{position:relative;z-index:2}
@keyframes tv-light-sweep{to{transform:translateX(2%);filter:brightness(1.14)}}
@keyframes question-drop{from{opacity:0;transform:translateY(-38px) scale(.92)}to{opacity:1;transform:none}}
@keyframes question-pop{from{opacity:0;transform:scale(1.22)}to{opacity:1;transform:none}}
@keyframes question-flip{from{opacity:0;transform:rotateX(65deg)}to{opacity:1;transform:none}}
@keyframes question-left{from{opacity:0;transform:translateX(-60px) skew(-6deg)}to{opacity:1;transform:none}}
@keyframes question-right{from{opacity:0;transform:translateX(60px) skew(6deg)}to{opacity:1;transform:none}}
@keyframes question-focus{from{opacity:0;filter:blur(12px);transform:scale(.92)}to{opacity:1;filter:none;transform:none}}
@keyframes question-rise{from{opacity:0;transform:translateY(42px) rotate(2deg)}to{opacity:1;transform:none}}
@keyframes question-stretch{from{opacity:0;transform:scaleX(1.3)}to{opacity:1;transform:none}}
@keyframes question-tilt{from{opacity:0;transform:translateY(-20px) rotate(-4deg)}to{opacity:1;transform:none}}
@keyframes question-finale{from{opacity:0;transform:scale(.65) rotate(5deg)}to{opacity:1;transform:none}}
@keyframes answer-correct{50%{transform:scale(1.025)}}@keyframes answer-wrong{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
@keyframes score-transfer-pulse{50%{transform:scale(1.14);color:#ffca66}}
@keyframes intro-hand{from{opacity:0;transform:translate(80px,-150px) rotate(-22deg)}to{opacity:.75;transform:translate(0) rotate(0)}}
@keyframes finale-rays{to{transform:rotate(360deg)}}@keyframes winner-arrive{from{opacity:0;transform:translateY(20px) scale(.88)}to{opacity:1;transform:none}}
@media(max-width:760px){.display-playing .gameplay{min-height:570px;padding:16px}.question-view h2.question-prompt{font-size:clamp(25px,6vw,38px)}.answer-choice{min-height:59px;padding:12px;font-size:15px}.answer-choice kbd{width:29px;height:29px}.scoreboard div{min-width:85px}.opening-hand :deep(.mack-hand){width:100px}.final-scoreboard div{min-width:100px}}
@media(prefers-reduced-motion:reduce){.display-playing .gameplay:before,.opening-hand,.finale:after{animation:none!important}.impact-hand{display:none}}
</style>
