<script setup lang="ts">
import { injectDootRoom } from '@doot-games/engine/vue'
import type { GamePlugin } from '@doot-games/sdk'
import { computed, onMounted, ref, watch } from 'vue'
import GameResults from '../../runtime/GameResults.vue'
import type { MackShow } from './show'

defineProps<{ plugin: GamePlugin }>()
const room = injectDootRoom()
const show = ref<MackShow | null>(null)
const myAnswers = ref<Record<string, number>>({})
const myMadness = ref<Record<number, number>>({})
const target = ref('')
const sent = ref(false)
const myId = computed(() => room.me.value.id)
const turnId = computed(() => show.value?.question?.turnId ?? '')
const myAnswer = computed(() => myAnswers.value[turnId.value] ?? null)
const inQuestion = computed(() => show.value?.phase === 'question' || show.value?.phase === 'mackback')
const attackingMe = computed(() => show.value?.attack?.target === myId.value && !show.value.attack.resolved)
const sentMadness = computed(() => show.value?.finale ? myMadness.value[show.value.finale.index] != null : true)
const eligibleTargets = computed(() => room.players.value.filter((p) => p.id !== myId.value && !(show.value?.locked ?? []).includes(p.id)))
const chargeCount = computed(() => show.value?.charges?.[myId.value] ?? 0)
const meRow = computed(() => show.value?.scores.find((row) => row.id === myId.value))
const amCorrect = computed(() => !!show.value && myAnswer.value != null && show.value.answer === myAnswer.value)
const resultText = computed(() => amCorrect.value ? 'Correct! Mack is trying to look surprised.' : myAnswer.value == null ? 'Time is up. The mystery remains.' : 'Not this time. Mack’s expression is entirely unrelated.')

onMounted(() => {
  room.onExtra('show', (v) => { show.value = (v as MackShow | null) ?? null })
  room.onExtra(`ans/*/${myId.value}`, (v, key) => {
    const turn = key.split('/')[1] ?? ''
    const choice = (v as { choice?: number } | null)?.choice
    if (Number.isInteger(choice)) myAnswers.value = { ...myAnswers.value, [turn]: choice as number }
  })
  room.onExtra(`madness/*/${myId.value}`, (v, key) => {
    const index = Number(key.split('/')[1])
    const choice = (v as { choice?: number } | null)?.choice
    if (Number.isInteger(index) && (choice === 0 || choice === 1)) myMadness.value = { ...myMadness.value, [index]: choice }
  })
})

watch(turnId, () => { sent.value = myAnswer.value != null; target.value = '' })
watch(() => show.value?.finale?.index, () => { sent.value = sentMadness.value })
watch(() => show.value?.question?.deadline, () => {
  const q = show.value?.question
  const choice = q ? myAnswers.value[q.turnId] : undefined
  if (q && choice != null && (show.value?.phase === 'question' || show.value?.phase === 'mackback')) room.publishExtra(`ans/${q.turnId}/${myId.value}`, { choice })
})

function answer(choice: number) {
  const q = show.value?.question
  if (!q || !inQuestion.value || sent.value) return
  sent.value = true
  myAnswers.value = { ...myAnswers.value, [q.turnId]: choice }
  room.publishExtra(`ans/${q.turnId}/${myId.value}`, { choice })
}

function laySmack() {
  const q = show.value?.question
  const victim = target.value
  if (!q || q.bonus || !inQuestion.value || (show.value?.attack && !show.value.attack.resolved) || chargeCount.value < 1 || !eligibleTargets.value.some((p) => p.id === victim)) return
  room.publishExtra(`smack/${q.turnId}/${myId.value}/${victim}`, { nonce: Date.now() })
  target.value = ''
}

function madness(choice: number) {
  const f = show.value?.finale
  if (!f || sentMadness.value) return
  sent.value = true
  myMadness.value = { ...myMadness.value, [f.index]: choice }
  room.publishExtra(`madness/${f.index}/${myId.value}`, { choice })
}
</script>

<template>
  <div class="phone" :class="{ retro: show?.hostState === 'retro' }" aria-live="polite">
    <div v-if="!room.ready.value" class="center"><h2>Joining the show…</h2></div>
    <div v-else-if="room.phase.value === 'lobby'" class="center"><span class="eyebrow">TRIVIA TAKEDOWN</span><h2>You’re in</h2><p>Keep this open. Mack has trivia, a retro surprise and one very large hand.</p><p class="score" v-if="room.isDriver.value">You’re the show runner. Start from the big screen when everyone is ready.</p></div>
    <template v-else-if="room.phase.value === 'results' && room.results.value"><GameResults :results="room.results.value as any" :me="myId" compact /><a href="/" class="back">Back to games</a></template>
    <div v-else-if="!show" class="center"><h2>Waiting for Mack…</h2><p>Keep the phone awake. The show will appear here.</p></div>
    <template v-else>
      <header class="top"><span class="eyebrow">{{ show.phase === 'mackback' ? '⏪ MACKBACK' : show.phase === 'finale' ? 'MACK MADNESS' : 'TRIVIA TAKEDOWN' }}</span><span v-if="meRow" class="score">{{ meRow.score.toLocaleString() }} pts</span></header>
      <template v-if="inQuestion && show.question">
        <p class="category">{{ show.question.category }} · {{ show.question.bonus ? 'Bonus' : `Question ${show.question.index}` }}</p>
        <h1>{{ show.question.prompt }}</h1>
        <div class="options"><button v-for="(choice, i) in show.question.choices" :key="i" type="button" :disabled="sent || (!!show.attack && !attackingMe)" :class="{ chosen: myAnswer === i, good: !inQuestion && show.answer === i, bad: !inQuestion && myAnswer === i && !amCorrect }" @click="answer(i)"><span>{{ String.fromCharCode(65 + i) }}</span>{{ choice }}</button></div>
        <p v-if="attackingMe" class="attack-alert" role="alert">✋ Mack has landed on you! Answer in five seconds!</p>
        <p v-else-if="show.attack && !show.attack.resolved" class="hint">{{ show.attack.attackerName }} laid the S’Mack on {{ show.attack.targetName }}. Everyone else is locked out.</p>
        <p v-else-if="sent" class="hint" role="status">Locked in. Watch the big screen for the reveal.</p>
        <div v-if="!show.question.bonus && chargeCount > 0 && !sent && (!show.attack || show.attack.resolved)" class="smack"><label for="victim">Use Lay the S’Mack</label><select id="victim" v-model="target"><option value="">Choose an unanswered opponent</option><option v-for="p in eligibleTargets" :key="p.id" :value="p.id">{{ p.name }}</option></select><button type="button" :disabled="!target" @click="laySmack">S’MACK!</button></div>
        <p v-if="show.phase === 'reveal'" class="hint">{{ resultText }}<br />{{ show.explanation }}</p>
      </template>
      <template v-else-if="show.phase === 'reveal' && show.question"><div class="center"><span class="eyebrow">THE ANSWER</span><h2>{{ show.question.choices[show.answer ?? -1] }}</h2><p>{{ resultText }}</p><p>{{ show.explanation }}</p></div></template>
      <div v-else-if="show.phase === 'finale' && show.finale" class="finale"><p class="rule">{{ show.finale.rule }}</p><h1>{{ show.finale.item }}</h1><div v-if="!show.finale.reveal" class="big-buttons"><button type="button" :disabled="sentMadness" @click="madness(0)">{{ show.finale.left }}</button><button type="button" :disabled="sentMadness" @click="madness(1)">{{ show.finale.right }}</button></div><p v-else class="hint">Answer: <b>{{ show.finale.correct === 0 ? show.finale.left : show.finale.right }}</b> · Your choice: {{ show.finale.choices?.[myId] == null ? 'no answer' : show.finale.choices[myId] === 0 ? show.finale.left : show.finale.right }}</p><p class="value">{{ show.finale.final ? 'FINAL CHALLENGE · 2,000' : `${show.finale.value} base · streak bonus` }}</p><p v-if="sentMadness && !show.finale.reveal" class="hint" role="status">Choice locked. Mack is doing mental arithmetic.</p></div>
      <div v-else-if="show.phase === 'winner'" class="center"><span class="eyebrow">THE CHAMPION</span><h2>{{ show.winner?.name }}</h2><p>{{ show.winner?.score.toLocaleString() }} points</p><p>{{ show.caption }}</p></div>
      <div v-else-if="show.phase === 'commercial'" class="center"><span class="eyebrow">COMMERCIAL BREAK</span><h2>{{ show.caption }}</h2><p>The show will resume shortly.</p></div>
      <div v-else class="center"><span class="eyebrow">{{ show.phase === 'opening' ? 'GET READY' : 'MACKBACK' }}</span><h2>{{ show.phase === 'opening' ? 'The show is starting!' : 'Welcome back to the past.' }}</h2><p>{{ show.caption }}</p></div>
    </template>
  </div>
</template>

<style scoped>
.phone{display:flex;flex:1;flex-direction:column;gap:14px;padding-bottom:10px;color:var(--ink)}.phone.retro{background:linear-gradient(145deg,color-mix(in srgb,#ed48bb 12%,transparent),transparent 55%)}.top{display:flex;align-items:center;justify-content:space-between;gap:8px}.eyebrow,.category{font-size:12px;font-weight:900;letter-spacing:.12em;color:var(--primary);text-transform:uppercase}.score{padding:5px 10px;border-radius:999px;background:var(--primary);color:var(--primary-ink);font-weight:900;font-size:12px}.phone h1{font-size:clamp(24px,7vw,34px);font-weight:950;line-height:1.08;text-align:center}.category{text-align:center;margin:0}.options{display:flex;flex-direction:column;gap:9px}.options button{display:flex;align-items:center;gap:11px;min-height:58px;padding:12px;text-align:left;border:3px solid var(--line);border-radius:13px;background:var(--surface);color:var(--ink);font:800 17px/1.2 system-ui,sans-serif;box-shadow:var(--shadow-sm)}.options button:disabled{opacity:.8}.options button span{display:grid;place-items:center;flex:none;width:30px;height:30px;border-radius:50%;background:var(--surface-2)}.options button.chosen{border-color:var(--primary)}.options button.good{border-color:#27a66c;background:color-mix(in srgb,#27a66c 14%,var(--surface))}.options button.bad{border-color:#c34254}.hint{margin:0;padding:12px;border-radius:10px;background:var(--surface-2);color:var(--ink-soft);font-weight:650;line-height:1.45;text-align:center}.attack-alert{margin:0;padding:14px;border-radius:12px;background:#c52d4b;color:#fff;font-weight:950;text-align:center}.smack{display:grid;grid-template-columns:1fr auto;gap:8px;padding:12px;border:2px dashed var(--primary);border-radius:12px}.smack label{grid-column:1/-1;font-size:12px;font-weight:900;color:var(--primary);text-transform:uppercase}.smack select,.smack button{min-width:0;padding:11px;border:var(--bd) solid var(--line);border-radius:9px;font:700 14px system-ui,sans-serif;background:var(--surface);color:var(--ink)}.smack button{background:#cf3150;color:white;border:0;font-weight:950}.smack button:disabled{opacity:.45}.center{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center}.center h2,.finale h1{font-size:clamp(28px,8vw,38px);font-weight:950;margin:0}.center p{max-width:32ch;margin:0;color:var(--ink-soft);line-height:1.45}.finale{display:flex;flex:1;flex-direction:column;justify-content:center;gap:18px;text-align:center}.rule{font-weight:850;color:var(--ink-soft);line-height:1.3}.big-buttons{display:grid;grid-template-columns:1fr 1fr;gap:10px}.big-buttons button{min-height:140px;padding:10px;border:0;border-radius:20px;background:var(--primary);color:var(--primary-ink);font:950 clamp(18px,5vw,24px)/1.1 system-ui,sans-serif;box-shadow:var(--shadow-sm)}.big-buttons button:disabled{opacity:.65}.value{text-align:center;font-size:12px;font-weight:900;letter-spacing:.1em;color:var(--primary)}.back{display:block;text-align:center;padding:12px;color:var(--primary);font-weight:800}
.options button{transition:transform .18s ease,border-color .18s ease,background .18s ease}.options button:active:not(:disabled){transform:scale(.98)}.options button.chosen{animation:pick .32s ease-out}.big-buttons button{transition:transform .18s ease,filter .18s ease}.big-buttons button:active:not(:disabled){transform:scale(.96)}@keyframes pick{50%{transform:scale(1.035)}}
@media(prefers-reduced-motion:reduce){.phone *{animation:none!important;transition:none!important}}
</style>
