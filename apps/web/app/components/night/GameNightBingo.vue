<script setup lang="ts">
import type { GameNightPlayer } from '../../../server/utils/gameNight'
import type { BingoPublicState } from '../../../server/utils/gameNightBingo'

const props = defineProps<{ state: BingoPublicState; status: string; players: GameNightPlayer[]; viewerRole: 'player' | 'display'; isLeader: boolean; busy: boolean }>()
const emit = defineEmits<{ command: [action: string, payload?: Record<string, unknown>] }>()
const called = computed(() => new Set(props.state.called))
const orderedPlayers = computed(() => [...props.players].sort((a, b) => b.score - a.score))
</script>

<template>
  <section class="panel bingo-game">
    <header class="game-hud"><span>BINGO</span><span>{{ state.packName }} · {{ state.index }} called</span></header>
    <div class="call-stage"><span class="eyebrow">{{ status === 'results' ? 'GAME RESULTS' : state.last ? 'JUST CALLED' : 'READY TO PLAY' }}</span><strong>{{ state.last ?? 'BINGO!' }}</strong><p v-if="status !== 'results'">The Party Leader calls from their phone. Your card marks itself as items are called.</p></div>
    <div v-if="viewerRole === 'player' && state.eligible && state.card" class="player-card" :style="{ gridTemplateColumns: `repeat(${state.size}, minmax(0, 1fr))` }" aria-label="Your Bingo card">
      <div v-for="(cell, index) in state.card.cells" :key="index" class="cell" :class="{ marked: cell && called.has(cell), free: !cell && state.card.free }">{{ cell || (state.card.free ? 'FREE' : '') }}</div>
    </div>
    <p v-if="viewerRole === 'display'" class="screen-note">Players, your unique Bingo cards are on your phones.</p>
    <div v-if="state.called.length" class="called-list"><span class="eyebrow">CALLED SO FAR</span><div><span v-for="(item, index) in state.called" :key="`${item}-${index}`">{{ item }}</span></div></div>
    <div v-if="status === 'results'" class="winner-list"><span class="eyebrow">{{ state.winners.length ? 'BINGO VERIFIED' : 'NO BINGO THIS TIME' }}</span><strong v-for="winner in state.winners" :key="winner.pid">{{ winner.name }} wins!</strong></div>
    <div v-if="status === 'playing' && viewerRole === 'player' && isLeader" class="game-controls"><button :disabled="busy || state.index >= state.total" @click="emit('command', 'call-next')">Call next item <span>→</span></button></div>
    <button v-if="status === 'playing' && viewerRole === 'player' && state.eligible" class="claim" :disabled="busy || !state.canClaim" @click="emit('command', 'claim-bingo')">BINGO!</button>
    <footer class="scoreboard"><div v-for="(player, index) in orderedPlayers" :key="player.id" :class="{ leading: index === 0 }"><b>{{ player.name }}</b><span>{{ player.score }}</span></div></footer>
    <div v-if="isLeader && viewerRole === 'player' && status === 'results'" class="game-controls"><button class="primary" @click="emit('command', 'return-to-lobby')">Return to Game Night</button></div>
  </section>
</template>

<style scoped>
.bingo-game{display:flex;flex-direction:column;min-height:430px;padding:20px;border:1px solid #4a3a3a;border-radius:16px;background:radial-gradient(ellipse at 50% 0,#63352b55,transparent 58%),linear-gradient(145deg,#292225,#171d20);color:#f2f3ef}.game-hud{display:flex;justify-content:space-between;gap:10px;padding-bottom:12px;border-bottom:1px solid #ffffff18;color:#bdc7c8;font:700 10px var(--font-mono,monospace);letter-spacing:.11em}.game-hud span:first-child{color:#ffbd4f}.call-stage{display:grid;justify-items:center;gap:5px;padding:18px 0 12px;text-align:center}.eyebrow{color:#20d6cd;font:700 9px var(--font-mono,monospace);letter-spacing:.17em}.call-stage strong{color:#ffca68;font:900 clamp(28px,4vw,46px)/1.05 Inter,ui-sans-serif,system-ui,sans-serif;letter-spacing:-.035em}.call-stage p,.screen-note{margin:0;color:#aebabc;font-size:11px;line-height:1.4;text-align:center}.player-card{display:grid;gap:4px;width:min(100%,410px);margin:4px auto 12px;padding:8px;border:1px solid #534343;border-radius:12px;background:#11181b}.cell{display:grid;place-items:center;min-height:clamp(36px,5vw,56px);padding:4px;border:1px solid #354347;border-radius:7px;background:#192226;color:#dbe2e1;text-align:center;font-size:clamp(8px,1vw,11px);line-height:1.2}.cell.marked{border-color:#e4ad4f;background:#523b20;color:#ffe0a0}.cell.free{border-color:#20d6cd;background:#164341;color:#b8fff9;font-size:10px;font-weight:900}.screen-note{margin:12px 0}.called-list{margin:7px 0 9px}.called-list>span{display:block;margin-bottom:7px}.called-list>div{display:flex;flex-wrap:wrap;gap:5px;max-height:78px;overflow:auto}.called-list>div span{padding:5px 7px;border:1px solid #38474a;border-radius:20px;background:#11191c;color:#c7d1d1;font-size:9px}.winner-list{display:grid;justify-items:center;gap:7px;padding:12px}.winner-list strong{color:#ffca68;font-size:18px}.game-controls{display:flex;justify-content:center;gap:8px;margin:8px 0}.game-controls button,.claim{padding:10px 15px;border:1px solid #57463b;border-radius:9px;background:#362a23;color:#f1e3d1;font-weight:800;cursor:pointer}.game-controls button.primary,.claim{border:0;background:#20d6cd;color:#102021}.claim{align-self:center;margin:4px 0 10px;padding:12px 22px;font-size:15px;letter-spacing:.08em}.claim:disabled,.game-controls button:disabled{opacity:.4;cursor:not-allowed}.scoreboard{display:flex;gap:7px;overflow:auto;padding:11px 0 1px;border-top:1px solid #ffffff18}.scoreboard div{display:grid;gap:3px;min-width:82px;padding:7px 9px;border:1px solid #35464a;border-radius:8px;background:#121a1d}.scoreboard b{overflow:hidden;color:#bec9ca;font-size:10px;text-overflow:ellipsis;white-space:nowrap}.scoreboard span{color:#fff;font:800 15px var(--font-mono,monospace)}.scoreboard .leading{border-color:#ffb83d}@media(max-width:760px){.bingo-game{min-height:450px;padding:16px}.player-card{gap:3px;padding:6px}.cell{min-height:38px}}@media(prefers-reduced-motion:reduce){.bingo-game *{animation:none!important;transition:none!important}}
</style>
