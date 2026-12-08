<script setup lang="ts">
import type { GameNightPlayer } from '../../../server/utils/gameNight'
import type { VoteBoxPublicState } from '../../../server/utils/gameNightVoteBox'

const props = defineProps<{ state: VoteBoxPublicState; status: string; players: GameNightPlayer[]; viewerId: string; viewerRole: 'player' | 'display'; isLeader: boolean; busy: boolean; remaining: number }>()
const emit = defineEmits<{ command: [action: string, payload?: Record<string, unknown>] }>()
const ratings = reactive<Record<string, number>>({})
watch(() => props.state.index, () => {
  for (const category of props.state.ratingCategories ?? []) ratings[category.id] = 5
})
const orderedPlayers = computed(() => [...props.players].sort((a, b) => b.score - a.score))
const canRate = computed(() => (props.state.ratingCategories ?? []).length > 0 && (props.state.ratingCategories ?? []).every(category => typeof ratings[category.id] === 'number'))
function rateAction() { emit('command', 'submit-ratings', { ratings: { ...ratings } }) }
</script>

<template>
  <section class="panel vote-box" :class="[`phase-${state.phase}`, `kind-${state.kind ?? 'done'}`]">
    <header class="game-hud"><span>VOTEBOX</span><b v-if="status === 'paused'" class="paused">PAUSED</b><b v-else-if="status === 'playing' && state.phase !== 'reveal'" class="clock">{{ remaining }}</b><span>ROUND {{ state.index }} / {{ state.total }}</span></header>
    <div v-if="status === 'results' || state.phase === 'finished'" class="vote-finale"><span class="eyebrow">VOTEBOX RESULTS</span><h2>Good guesses. Questionable taste.</h2><p>{{ orderedPlayers[0]?.name ?? 'The room' }} leads the scoreboard.</p></div>
    <div v-else class="round-view">
      <span class="subject">{{ state.subject }}</span><h2>{{ state.prompt }}</h2>
      <div v-if="state.kind === 'guess'" class="options">
        <template v-for="(option, index) in state.options ?? []" :key="`${state.index}-${index}`">
          <button v-if="status === 'playing' && state.phase === 'guess' && viewerRole === 'player' && state.eligible && !state.submitted" class="option" @click="emit('command', 'answer', { choice: index })"><kbd>{{ String.fromCharCode(65 + index) }}</kbd>{{ option }}</button>
          <div v-else class="option" :class="{ correct: state.phase === 'reveal' && state.correctIndex === index }"><kbd>{{ String.fromCharCode(65 + index) }}</kbd>{{ option }}<b v-if="state.phase === 'reveal' && state.correctIndex === index">✓</b></div>
        </template>
      </div>
      <div v-else-if="state.kind === 'rate'" class="rating-list">
        <div v-for="category in state.ratingCategories ?? []" :key="category.id" class="rating-row"><b>{{ category.label }}</b><div v-if="status === 'playing' && state.phase === 'rate' && viewerRole === 'player' && state.eligible && !state.submitted" class="rating-values"><button v-for="value in 10" :key="value" type="button" :class="{ selected: ratings[category.id] === value }" @click="ratings[category.id] = value">{{ value }}</button></div><span v-else class="average">{{ state.ratingAverages?.[category.id]?.toFixed(1) ?? 'Players are rating on their phones' }}</span></div>
        <button v-if="status === 'playing' && state.phase === 'rate' && viewerRole === 'player' && state.eligible && !state.submitted" class="submit-rating" :disabled="busy || !canRate" @click="rateAction">Lock in ratings</button>
      </div>
      <p v-if="state.submitted && state.phase !== 'reveal'" class="locked">Locked in. See what the room thinks when everyone is done.</p>
      <p v-if="viewerRole === 'display' && state.phase !== 'reveal'" class="locked">Players, answer on your phones.</p>
      <p v-if="state.phase === 'reveal' && state.correctIndex !== undefined" class="reveal-note">The correct answer: {{ state.options?.[state.correctIndex] }}</p>
    </div>
    <footer class="scoreboard"><div v-for="(player, index) in orderedPlayers" :key="player.id" :class="{ leading: index === 0 }"><b>{{ player.name }}</b><span>{{ player.score }}</span></div></footer>
    <div v-if="isLeader && viewerRole === 'player'" class="game-controls"><button v-if="status === 'playing'" @click="emit('command', 'pause')">Pause</button><button v-if="status === 'paused'" @click="emit('command', 'resume')">Resume</button><button v-if="status === 'results'" class="primary" @click="emit('command', 'return-to-lobby')">Return to Game Night</button></div>
  </section>
</template>

<style scoped>
.vote-box{display:flex;flex-direction:column;min-height:430px;padding:20px;border:1px solid #35464a;border-radius:16px;background:linear-gradient(145deg,#1b292d,#151d21);color:#f2f3ef}.game-hud{display:flex;align-items:center;justify-content:space-between;padding-bottom:12px;border-bottom:1px solid #ffffff18;color:#b4c2c3;font:700 10px var(--font-mono,monospace);letter-spacing:.14em}.game-hud span:first-child,.eyebrow{color:#20d6cd}.clock{display:grid;place-items:center;width:38px;height:38px;border:2px solid #ffb83d;border-radius:50%;color:#fff;font:900 16px var(--font-display,system-ui)}.round-view{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:22px 5px;text-align:center}.subject{color:#20d6cd;font:700 10px var(--font-mono,monospace);letter-spacing:.13em;text-transform:uppercase}.round-view h2{margin:0;font:800 clamp(22px,3vw,34px)/1.15 Inter,ui-sans-serif,system-ui,sans-serif;letter-spacing:-.035em}.options{display:grid;grid-template-columns:1fr 1fr;gap:9px;width:min(640px,100%);margin-top:8px}.option{display:flex;align-items:center;gap:10px;min-height:54px;padding:10px 12px;border:1px solid #405256;border-radius:10px;background:#11191c;color:#f2f3ef;text-align:left;font-weight:700}.options button{cursor:pointer}.options button:hover,.options button:focus-visible{border-color:#20d6cd;background:#173638;outline:2px solid #20d6cd55}.option kbd{display:grid;place-items:center;flex:none;width:26px;height:26px;border-radius:50%;background:#ffffff18;color:#20d6cd;font:800 12px var(--font-mono,monospace)}.option.correct{border-color:#61dfa0;background:#174532}.option>b{margin-left:auto;color:#74eeaa}.rating-list{display:grid;gap:9px;width:min(620px,100%);margin-top:8px}.rating-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 10px;border:1px solid #36494c;border-radius:9px;background:#11191c}.rating-row>b{font-size:12px}.rating-values{display:flex;gap:3px}.rating-values button{width:29px;height:31px;border:1px solid #3d5054;border-radius:6px;background:#1b282c;color:#d6dfdf;font-size:11px;cursor:pointer}.rating-values button.selected{border-color:#ffb83d;background:#513a1e;color:#ffd88b}.average{color:#ffca68;font:800 15px var(--font-mono,monospace)}.submit-rating{justify-self:center;padding:11px 18px;border:0;border-radius:8px;background:#20d6cd;color:#102021;font-weight:800;cursor:pointer}.submit-rating:disabled{opacity:.5}.locked{margin:7px 0 0;color:#aebabc;font-size:12px}.reveal-note{color:#b4c7c7;font-size:12px}.vote-finale{display:grid;place-content:center;flex:1;text-align:center}.vote-finale h2{font:800 28px Inter,ui-sans-serif,system-ui,sans-serif}.vote-finale p{color:#b4c2c3}.scoreboard{display:flex;gap:7px;overflow:auto;padding:11px 0 1px;border-top:1px solid #ffffff18}.scoreboard div{display:grid;gap:3px;min-width:82px;padding:7px 9px;border:1px solid #35464a;border-radius:8px;background:#121a1d}.scoreboard b{overflow:hidden;color:#bec9ca;font-size:10px;text-overflow:ellipsis;white-space:nowrap}.scoreboard span{color:#fff;font:800 15px var(--font-mono,monospace)}.scoreboard .leading{border-color:#ffb83d}.game-controls{display:flex;justify-content:center;gap:8px;margin-top:9px}.game-controls button{padding:9px 12px;border:1px solid #46565a;border-radius:8px;background:#222f33;color:#e7efee;font-weight:700;cursor:pointer}.game-controls button.primary{border:0;background:#20d6cd;color:#102020}@media(max-width:760px){.vote-box{min-height:470px;padding:16px}.options{grid-template-columns:1fr}.rating-row{align-items:flex-start;flex-direction:column}.rating-values{width:100%;justify-content:space-between}.rating-values button{flex:1}}@media(prefers-reduced-motion:reduce){.vote-box *{animation:none!important;transition:none!important}}
</style>
