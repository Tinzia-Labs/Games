<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import MackHand from './MackHand.vue'
import OpeningSequence from './OpeningSequence.vue'
import { createMackAudio, type MackSound } from './audio'
import { VERIFIED_MACKBACK_BANK, VERIFIED_MACK_MADNESS_BANK, VERIFIED_STARTER_BANK } from './questions'
import { createEpisode, createMadnessOrder } from './logic'
import { FICTIONAL_COMMERCIALS, pickRandom } from './productionContent'
import { nextContextualDialogue, type GameplaySituation, type DialogueLine } from './contextualDialogue'
import { pickFresh, pickOpening, readReplayMemory, rememberEpisode, type ReplayMemory } from './replayMemory'
type Cue = { title: string; caption: string; kind: string; sound: MackSound; questionIndex?: number; bonusIndex?: number; challengeIndex?: number; commercialBeat?: number; dialogue?: DialogueLine; duration?: number }
const props = withDefaults(defineProps<{ musicVolume?: number; narrationVolume?: number; effectsVolume?: number }>(), { musicVolume: .42, narrationVolume: 1, effectsVolume: .7 })
function newEpisodeSeed() { return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}` }
const episodeSeed = ref(newEpisodeSeed())
const studioMemory = ref<ReplayMemory>(readReplayMemory('studio'))
const selectionMemory = ref<ReplayMemory>(studioMemory.value)
const episode = computed(() => createEpisode(episodeSeed.value, { questionCount: 10, bonusFrequency: 'normal', recentQuestionIds: selectionMemory.value.questions, recentMackBackIds: selectionMemory.value.mackBacks }))
const madnessOrder = computed(() => createMadnessOrder(episodeSeed.value, VERIFIED_MACK_MADNESS_BANK.length))
const activeOpening = ref<Exclude<import('./OpeningSequence.vue').OpeningMode, 'random'>>('loading')
const activeAd = ref(pickFresh(FICTIONAL_COMMERCIALS, studioMemory.value.commercials))
const ad = computed(() => activeAd.value)
const questionScenarios: GameplaySituation[] = ['all-correct', 'only-one-correct', 'timeout', 'winning-streak', 'all-incorrect', 'comeback', 'tie', 'losing-streak', 'lead-change', 'only-one-correct']
const cues = computed<Cue[]>(() => {
  const usedDialogueIds = new Set<string>()
  const questionCues = episode.value.regular.flatMap((question, index): Cue[] => {
    const number = index + 1
    const situation = questionScenarios[index % questionScenarios.length]!
    const reaction = nextContextualDialogue(situation, usedDialogueIds)
    const rows: Cue[] = [
      { title: `Question ${number}`, caption: question.intro, kind: 'question', sound: 'transition', questionIndex: index },
      { title: `Question ${number} · lock in`, caption: 'The clock is running. Confidence is not a substitute for reading.', kind: 'countdown', sound: 'countdown', questionIndex: index, duration: 4200 },
      { title: `Question ${number} · ${situation.replaceAll('-', ' ')} reaction`, caption: reaction.text, kind: 'correct', sound: 'correct', questionIndex: index, dialogue: reaction },
    ]
    if (number === 4) rows.push({ title: 'Lay the S’Mack', caption: 'The giant hand has entered the chat. Please secure your confidence.', kind: 'smack', sound: 'slap-room' })
    if (number === 5) {
      rows.push({ title: 'MackBack rewind', caption: 'Rewind the tape. The decade called; it wants its hair back.', kind: 'retro', sound: 'rewind' })
      const bonus = episode.value.bonuses[0] ?? pickRandom(VERIFIED_MACKBACK_BANK)
      rows.push({ title: 'MackBack nostalgia question', caption: bonus.prompt, kind: 'mackback', sound: 'transition', bonusIndex: 0 })
    }
    if (number === 6) rows.push({ title: 'Scoreboard transfer', caption: 'Two thousand points change hands. The scoreboard has requested a witness.', kind: 'score', sound: 'correct' })
    if (number === 8) rows.push(...ad.value.beats.map((beat, beatIndex): Cue => ({ title: `${ad.value.brand} · scene ${beatIndex + 1}`, caption: beat.line, kind: 'commercial', sound: beatIndex === 0 ? ad.value.jingle : 'transition', commercialBeat: beatIndex, duration: 2200 })))
    return rows
  })
  return [
    { title: 'Cold open', caption: 'The trivia is loading. The host is not. That part is intentional.', kind: 'opening', sound: 'theme', duration: 7000 },
    { title: 'Player introductions', caption: 'A warm welcome to our contestants, who have not yet seen the scoreboard.', kind: 'players', sound: 'transition' },
    ...questionCues,
    { title: 'Return of the…', caption: 'The regular game is over. Mack has found another way to make this worse.', kind: 'return', sound: 'finale' },
    { title: 'Mack Madness · grand finale', caption: 'Fast calls, rising stakes, one last chance to change the board.', kind: 'madness', sound: 'finale', duration: 5200 },
    ...madnessOrder.value.slice(0, 5).map((challengeIndex, index): Cue => ({ title: `Mack Madness · challenge ${index + 1}`, caption: 'Two choices. One fact. Almost no time to reconsider.', kind: 'challenge', sound: 'countdown', challengeIndex, duration: 2800 })),
    { title: 'Winner celebration', caption: 'Riley takes the win. Mack is graciously requesting a recount.', kind: 'winner', sound: 'winner', duration: 5200 },
    { title: 'Closing credits', caption: 'Thanks for playing. Return all borrowed confidence to the lobby.', kind: 'credits', sound: 'theme', duration: 5200 },
  ]
})
const current = ref(0), isPlaying = ref(false), hasStarted = ref(false), cueDuration = ref(3600)
const audio = createMackAudio()
let timer: ReturnType<typeof setTimeout> | undefined
const cue = computed(() => cues.value[current.value]!)
const question = computed(() => cue.value.kind === 'mackback' ? episode.value.bonuses[cue.value.bonusIndex ?? 0] ?? VERIFIED_MACKBACK_BANK[0]! : episode.value.regular[cue.value.questionIndex ?? 0] ?? VERIFIED_STARTER_BANK[0]!)
const narration = computed(() => {
  if (cue.value.kind === 'question') return `${question.value.intro} ${question.value.prompt}`
  if (cue.value.kind === 'countdown' && cue.value.questionIndex != null) return `${question.value.prompt} Lock in your answer. Twenty seconds.`
  if (cue.value.kind === 'correct' && cue.value.questionIndex != null) return `The answer is ${question.value.choices[question.value.correct]}. ${cue.value.caption} ${question.value.explanation}`
  return cue.value.caption
})
const activeCommercialBeat = computed(() => ad.value.beats[cue.value.commercialBeat ?? 0] ?? ad.value.beats[0]!)
const scriptAssetId = computed(() => cue.value.dialogue?.assetId ?? (cue.value.kind === 'commercial' ? `mack.ad.${ad.value.id}.beat-${String((cue.value.commercialBeat ?? 0) + 1).padStart(2, '0')}` : undefined))
const challenge = computed(() => VERIFIED_MACK_MADNESS_BANK[cue.value.challengeIndex ?? 0]!)
const screenClass = computed(() => 'screen-' + cue.value.kind)
function clearTimer() { if (timer) clearTimeout(timer); timer = undefined }
let episodePrepared = false
function prepareEpisode() {
  selectionMemory.value = studioMemory.value
  episodeSeed.value = newEpisodeSeed()
  activeOpening.value = pickOpening(selectionMemory.value.openings)
  activeAd.value = pickFresh(FICTIONAL_COMMERCIALS, selectionMemory.value.commercials)
  const freshEpisode = episode.value
  studioMemory.value = rememberEpisode('studio', selectionMemory.value, {
    questions: freshEpisode.regular.map((item) => item.id),
    mackBacks: freshEpisode.bonuses.map((item) => item.id),
    commercials: [activeAd.value.id],
    opening: activeOpening.value,
  })
  episodePrepared = true
}
function showCue(index: number, advance = isPlaying.value) {
  clearTimer()
  current.value = (index + cues.value.length) % cues.value.length
  hasStarted.value = true
  const active = cue.value
  audio.setVolumes({ music: props.musicVolume, narration: props.narrationVolume, effects: props.effectsVolume })
  audio.play(active.sound)
  if (active.kind === 'return' || active.kind === 'madness' || active.kind === 'challenge') audio.startMusic('finale')
  else if (active.kind === 'opening') audio.startMusic('theme')
  if (advance) timer = setTimeout(() => showCue(current.value + 1, true), Math.max(active.duration ?? cueDuration.value, 400))
}
function play() {
  audio.wake()
  if (!episodePrepared || (hasStarted.value && current.value === cues.value.length - 1)) {
    prepareEpisode()
    current.value = 0
    hasStarted.value = false
  }
  isPlaying.value = true
  showCue(hasStarted.value ? current.value : 0, true)
}
function pause() { isPlaying.value = false; clearTimer(); audio.stopMusic() }
function replay() { isPlaying.value = false; clearTimer(); episodePrepared = false; hasStarted.value = false; play() }
function selectCue(index: number) { isPlaying.value = false; clearTimer(); audio.stopMusic(); showCue(index, false) }
function next() { isPlaying.value ? showCue(current.value + 1, true) : selectCue(current.value + 1) }
function previous() { selectCue(current.value - 1) }
watch(() => [props.musicVolume, props.narrationVolume, props.effectsVolume] as const, ([music, narration, effects]) => audio.setVolumes({ music, narration, effects }), { immediate: true })
onBeforeUnmount(() => { clearTimer(); audio.stop() })
</script>

<template>
  <section class="episode">
    <header><span>TRIVIA TAKEDOWN · SCRIPTED REVIEW CUT</span><b>{{ String(current + 1).padStart(2, '0') }} / {{ cues.length }}</b></header>
    <div class="screen" :class="screenClass" :key="current">
      <OpeningSequence v-if="cue.kind === 'opening'" :mode="activeOpening" :music-volume="musicVolume" :narration-volume="narrationVolume" :effects-volume="effectsVolume" />
      <template v-else-if="cue.kind === 'players'"><p class="kicker">TONIGHT’S CONTESTANTS</p><h1 class="players"><span>RILEY</span><span>CASEY</span><span>JORDAN</span></h1></template>
      <template v-else-if="cue.kind === 'question' || cue.kind === 'countdown' || cue.kind === 'correct' || cue.kind === 'mackback'"><p class="kicker">{{ cue.kind === 'mackback' ? 'MACKBACK' : question.category }} · {{ question.difficulty.toUpperCase() }} · {{ cue.kind === 'mackback' ? 'NOSTALGIA BONUS' : `QUESTION ${(cue.questionIndex ?? 0) + 1} / 10` }}</p><h1>{{ cue.kind === 'question' || cue.kind === 'mackback' ? question.prompt : cue.kind === 'countdown' ? 'LOCK IN YOUR ANSWER' : `THE ANSWER IS ${question.choices[question.correct]}!` }}</h1><p class="question-intro">{{ question.intro }}</p><div class="answers"><span v-for="(answer, i) in question.choices" :key="i" :class="{ answer: cue.kind === 'correct' && i === question.correct }">{{ String.fromCharCode(65 + i) }} · {{ answer }}</span></div><p v-if="cue.kind === 'correct'" class="explanation">{{ question.explanation }}</p><div v-if="cue.kind === 'countdown'" class="countdown"><i /></div></template>
      <template v-else-if="cue.kind === 'smack'"><MackHand class="big-hand" /><h1>S’MACK!</h1><b>CASEY → RILEY</b></template>
      <template v-else-if="cue.kind === 'retro'"><p class="kicker">⏪ MACKBACK ⏪</p><h1>BE KIND.<br />REWIND.</h1><MackHand class="retro-hand" /></template>
      <template v-else-if="cue.kind === 'commercial'"><p class="kicker">A WORD FROM OUR FICTIONAL SPONSOR · SCENE {{ (cue.commercialBeat ?? 0) + 1 }} / 3</p><div class="snack-drawer" :class="`ad-${ad.visual}`"><span>{{ ({ drawer: '🍪', pickle: '🥒', sock: '🧦', vacuum: '🧹', seltzer: '🥫', drops: '👁️', remote: '📺', lid: '🥡' } as Record<string, string>)[ad.visual] }}</span><i /></div><h1>{{ ad.brand }}</h1><b class="ad-badge">{{ ad.tagline }}</b><p class="commercial-copy"><b>{{ activeCommercialBeat.scene }}</b><br />{{ activeCommercialBeat.line }}</p></template>
      <template v-else-if="cue.kind === 'score'"><p class="kicker">SCORE TRANSFER</p><h1 class="transfer">CASEY · 2,000　⇢　RILEY · +2,000</h1><MackHand class="score-hand" /></template>
      <template v-else-if="cue.kind === 'return'"><p class="return">RETURN OF THE…</p><MackHand class="return-hand" /></template>
      <template v-else-if="cue.kind === 'madness' || cue.kind === 'challenge'"><p class="return">{{ cue.kind === 'madness' ? 'RETURN OF THE…' : `MACK MADNESS · CHALLENGE ${(cue.challengeIndex ?? 0) + 1} / 5` }}</p><h1>{{ cue.kind === 'challenge' ? challenge.item : 'MACK MADNESS' }}</h1><div v-if="cue.kind === 'challenge'" class="madness-meter" aria-label="Finale challenge progress"><i v-for="n in 5" :key="n" :class="{ active: n <= (cue.challengeIndex ?? 0) + 1 }" /></div><div class="choices"><span>{{ challenge.trueLabel }}</span><b>OR</b><span>{{ challenge.falseLabel }}</span></div><p class="question-intro">{{ cue.kind === 'challenge' ? 'Call it now. Your first instinct is either brilliant or about to be very public.' : 'Five rapid-fire calls. Every second counts.' }}</p><MackHand class="madness-hand" /></template>
      <template v-else-if="cue.kind === 'winner'"><p class="kicker">THE CHAMPION</p><h1 class="champion">RILEY</h1><b>6,450 POINTS</b><MackHand class="winner-hand" /><strong class="confetti">✦ ✧ ✦ ✧ ✦</strong></template>
      <template v-else><p class="credits-title">TRIVIA TAKEDOWN</p><h1>THANKS FOR PLAYING</h1><p>Hosted by Mack · Questions by Tinzia · Music by the tiny synth orchestra</p></template>
    </div>
    <div class="caption"><b>{{ cue.title }}</b><span>{{ narration }}</span><code v-if="scriptAssetId">{{ scriptAssetId }}</code><small>Text script only · waiting for Mack’s selected voice</small></div>
    <div class="transport"><button @click="previous">◀ Previous</button><button @click="isPlaying ? pause() : play()">{{ isPlaying ? 'Pause' : 'Play episode' }}</button><button @click="replay">Replay from start</button><button @click="next">Next ▶</button><label>Animation timing <input v-model.number="cueDuration" type="range" min="1600" max="8000" step="400" /><small>{{ (cueDuration / 1000).toFixed(1) }}s / scene</small></label></div>
    <nav class="cue-list" aria-label="Replay individual episode sequences"><button v-for="(item, index) in cues" :key="index" :class="{ active: index === current }" @click="selectCue(index)">{{ String(index + 1).padStart(2, '0') }} · {{ item.title }}</button></nav>
  </section>
</template>

<style scoped>
.episode{display:grid;gap:9px;width:100%;color:white;text-align:left}.episode>header{display:flex;justify-content:space-between;color:#FFB83D;font-size:10px;font-weight:900;letter-spacing:.14em}.screen{position:relative;isolation:isolate;display:grid;place-content:center;justify-items:center;gap:12px;min-height:330px;overflow:hidden;padding:18px;border:8px solid #202A30;border-radius:25px;background:radial-gradient(ellipse at 50% 25%,#26343B,#101518 75%);text-align:center;animation:screen-in .4s both}.screen:before{content:'';position:absolute;inset:0;z-index:-1;opacity:.14;background:repeating-linear-gradient(0deg,transparent 0 3px,#000 4px 5px)}.screen h1{max-width:24ch;margin:0;color:#FFB83D;font-size:clamp(24px,5vw,48px);line-height:1.02;text-shadow:0 4px #5E4924}.kicker,.return{margin:0;color:#FFB83D;font-size:11px;font-weight:1000;letter-spacing:.17em}.players{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}.players span{padding:9px 13px;border:2px solid #FFB83D;border-radius:8px;background:#ffffff13;animation:player-in .45s both}.players span:nth-child(2){animation-delay:.15s}.players span:nth-child(3){animation-delay:.3s}.answers{display:grid;grid-template-columns:1fr 1fr;gap:7px;width:min(600px,95%)}.answers span{padding:9px;border-radius:8px;background:#fff2;font-size:13px;font-weight:800}.answers .answer{outline:2px solid #36C98F;background:#145e45}.countdown{width:min(550px,90%);height:8px;border-radius:8px;background:#fff4}.countdown i{display:block;width:75%;height:100%;border-radius:8px;background:#FFB83D;animation:timer 3s linear infinite alternate}.big-hand{width:min(250px,48vw);animation:slam .5s both}.screen-smack h1{margin-top:-55px;color:#ffcf60;font-size:clamp(42px,8vw,78px)}.screen-retro{background:repeating-linear-gradient(0deg,#172126 0 3px,#27343B 4px 7px);filter:saturate(1.5)}.screen-retro h1{color:#20D6CD}.retro-hand{width:120px;rotate:180deg}.screen-commercial{background:radial-gradient(ellipse,#3B3929,#181F24 75%)}.ad-badge{padding:10px;border:3px dashed #FFB83D;border-radius:50%;transform:rotate(8deg)}.transfer{font-size:clamp(18px,4vw,38px)!important}.score-hand{position:absolute;right:0;bottom:-8px;width:95px;rotate:22deg}.return{font-size:clamp(22px,5vw,46px)}.return-hand{width:160px;rotate:10deg;animation:slam .5s both}.choices{display:flex;align-items:center;gap:12px}.choices span{padding:10px 13px;border-radius:8px;background:white;color:#222;font-weight:1000}.choices b{color:#FFB83D}.madness-hand{position:absolute;right:0;top:8px;width:95px;rotate:15deg;opacity:.45}.champion{font-size:clamp(52px,10vw,100px)!important}.winner-hand{width:145px;animation:cheer .6s infinite alternate}.confetti{position:absolute;top:12px;left:10px;color:#FFB83D;font-size:26px;letter-spacing:.5em}.credits-title{margin:0;color:#FFB83D;font-size:22px;font-weight:1000;letter-spacing:.12em}.caption{display:grid;gap:2px;font-size:12px}.caption b{color:#FFB83D}.transport{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.transport button,.cue-list button{padding:7px 9px;border:1px solid #fff3;border-radius:7px;background:#222B32;color:#fff;font:700 11px system-ui;cursor:pointer}.transport label{display:flex;align-items:center;gap:7px;margin-left:auto;font-size:11px}.transport input{width:100px;accent-color:#FFB83D}.transport small{color:#ddd}.cue-list{display:flex;gap:5px;overflow:auto;padding:2px 0 6px}.cue-list button{flex:none;font-weight:600}.cue-list button.active{border-color:#FFB83D;color:#FFB83D;background:#FFB83D1a}.screen-opening{min-height:360px;padding:4px}.screen-opening :deep(.opening){width:100%;min-height:350px}.screen-opening :deep(.opening-loading){min-height:350px}@keyframes player-in{from{opacity:0;translate:0 14px}to{opacity:1;translate:0 0}}@keyframes timer{to{width:8%}}@keyframes slam{from{transform:translateY(-65vh) rotate(-30deg)}to{transform:translateY(18px) rotate(0)}}@keyframes cheer{to{transform:rotate(15deg) translateY(-10px)}}@keyframes screen-in{from{opacity:.45;scale:.97}to{opacity:1;scale:1}}@media(max-width:600px){.screen{min-height:270px;padding:10px;border-width:5px;border-radius:16px}.answers{grid-template-columns:1fr}.transport label{width:100%;margin:0}.players{gap:4px}.players span{padding:6px}.cue-list button{font-size:10px}}
.snack-drawer{position:relative;display:grid;place-items:center;width:112px;height:62px;border:4px solid #ffb83d;border-radius:10px;background:linear-gradient(#e8b064,#9c582d);box-shadow:inset 0 7px #ffd89555,0 8px #0008;animation:drawer-bump .9s ease-in-out infinite alternate}.snack-drawer span{font-size:34px;animation:snack-pop .9s ease-in-out infinite alternate}.snack-drawer i{position:absolute;right:-9px;top:24px;width:13px;height:9px;border-radius:4px;background:#ffb83d}.snack-drawer.ad-pickle{background:linear-gradient(140deg,#718742,#24341e)}.snack-drawer.ad-sock{background:linear-gradient(140deg,#6d5481,#31223d)}.snack-drawer.ad-vacuum{background:linear-gradient(140deg,#45829b,#203d4a)}.snack-drawer.ad-seltzer{background:linear-gradient(140deg,#bc8431,#513818)}.snack-drawer.ad-drops{background:linear-gradient(140deg,#367d9c,#183b4a)}.snack-drawer.ad-remote{background:linear-gradient(140deg,#76808a,#323941)}.snack-drawer.ad-lid{background:linear-gradient(140deg,#957250,#4a3827)}.commercial-copy,.question-intro{max-width:50ch;margin:0;color:#d8e0e2;font-size:13px;line-height:1.35}.caption code{color:#20d6cd;font-size:9px;overflow-wrap:anywhere}.caption small{color:#aab7b9;font-size:9px}.madness-meter{display:flex;gap:5px}.madness-meter i{width:40px;height:6px;border-radius:9px;background:#ffffff2a}.madness-meter i.active{background:#ffb83d;box-shadow:0 0 12px #ffb83d88;animation:meter-pop .35s both}@keyframes drawer-bump{to{transform:translateY(-5px) rotate(-2deg)}}@keyframes snack-pop{to{transform:translateY(-7px) rotate(8deg)}}@keyframes meter-pop{from{transform:scaleX(.3)}to{transform:scaleX(1)}}@media(prefers-reduced-motion:reduce){.screen,.players span,.countdown i,.big-hand,.return-hand,.winner-hand,.snack-drawer,.snack-drawer span,.madness-meter i{animation:none!important}}
</style>
