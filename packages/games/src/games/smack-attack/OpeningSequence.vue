<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { announce, cancelSpeech } from '@doot-games/ui'
import { createMackAudio } from './audio'
import MackHand from './MackHand.vue'

export type OpeningMode = 'random' | 'loading' | 'survey'
const props = withDefaults(defineProps<{ mode?: OpeningMode; reducedMotion?: boolean; musicVolume?: number; narrationVolume?: number; effectsVolume?: number }>(), { mode: 'random', reducedMotion: false, musicVolume: .42, narrationVolume: 1, effectsVolume: .7 })
const selected = ref<Exclude<OpeningMode, 'random'>>('loading')
const step = ref(0)
const progress = ref(0)
const audio = createMackAudio()
let timers: ReturnType<typeof setTimeout>[] = []
let progressTimer: ReturnType<typeof setInterval> | undefined

const loadingLines = [
  'Still loading? Mack says this is a feature. Mack also once buffered a microwave.',
  'The trivia is loading. The host is not. That part is intentional.',
  'Please wait while Mack locates the start button he just pressed.',
  'Loading facts. Unloading Mack’s confidence may take longer.',
]
const surveyLines = [
  'Survey says: you were expecting a different show. Excellent instincts.',
  'Four answers on the board, and every one of them is Mack. The survey is under review.',
  'The board has spoken. It would like a different host. Too bad.',
]
const chosenLine = ref('')
const heading = ref('THE BIG SURVEY')
const slots = ref(['', '', '', ''])

function later(ms: number, action: () => void) {
  timers.push(setTimeout(action, props.reducedMotion ? Math.min(ms, 250) : ms))
}
function say(line: string) {
  chosenLine.value = line
  announce(line, { rate: 0.94, pitch: 0.65, volume: props.narrationVolume })
}
function start() {
  timers.forEach(clearTimeout)
  timers = []
  if (progressTimer) clearInterval(progressTimer)
  cancelSpeech()
  selected.value = props.mode === 'random' ? (Math.random() < 0.5 ? 'loading' : 'survey') : props.mode
  step.value = 0
  progress.value = 0
  slots.value = ['', '', '', '']
  heading.value = 'THE BIG SURVEY'
  chosenLine.value = ''
  audio.wake()
  audio.play('transition')

  if (selected.value === 'loading') {
    progressTimer = setInterval(() => { progress.value = Math.min(92, progress.value + 2) }, props.reducedMotion ? 20 : 120)
    later(2500, () => { step.value = 1; say(loadingLines[Math.floor(Math.random() * loadingLines.length)]!); audio.play('transition') })
    later(4200, () => { step.value = 2; if (progressTimer) clearInterval(progressTimer); audio.play('slap-room') })
    later(4950, () => { step.value = 3; progress.value = 100; audio.play('winner') })
  } else {
    later(1300, () => { step.value = 1; audio.play('slap-room') })
    later(1750, () => { step.value = 2 })
    for (let i = 0; i < 4; i++) later(1900 + i * 620, () => { slots.value[i] = 'MACK'; audio.play('transition') })
    later(4650, () => { step.value = 2; heading.value = 'TRIVIA TAKEDOWN'; say(surveyLines[Math.floor(Math.random() * surveyLines.length)]!); audio.play('winner') })
  }
}
onMounted(start)
onBeforeUnmount(() => { timers.forEach(clearTimeout); if (progressTimer) clearInterval(progressTimer); cancelSpeech(); audio.stop() })
watch(() => [props.musicVolume, props.narrationVolume, props.effectsVolume] as const, ([music, narration, effects]) => audio.setVolumes({ music, narration, effects }), { immediate: true })
defineExpose({ replay: start })
</script>

<template>
  <section class="opening" :class="[`opening-${selected}`, `step-${step}`, { 'reduced-motion': reducedMotion }]" aria-live="polite">
    <template v-if="selected === 'loading'">
      <div v-if="step < 3" class="loader">
        <p>Trivia - Loading...</p>
        <div class="bar"><span :style="{ width: `${progress}%` }" /></div>
      </div>
      <div v-if="step === 1" class="mack-interrupt"><span>MACK INTERRUPTS</span><p>{{ chosenLine }}</p></div>
      <div v-if="step === 2" class="impact"><MackHand /><span>WHAP!</span></div>
      <div v-if="step === 3" class="title-reveal"><p>COMEDY TRIVIA · HOSTED BY MACK</p><h1>Trivia Takedown</h1><span>THE SHOW STARTS NOW</span></div>
    </template>
    <template v-else>
      <div class="survey-board">
        <header :class="{ transformed: heading !== 'THE BIG SURVEY' }">{{ heading }}</header>
        <div class="survey-slots"><div v-for="(slot, i) in slots" :key="i" :class="{ revealed: slot }"><b>{{ i + 1 }}</b><strong>{{ slot || '••••••••••' }}</strong><span v-if="slot">{{ slot }}</span></div></div>
      </div>
      <div v-if="step === 1" class="board-smack"><MackHand /><b>KA-POW!</b></div>
      <p class="survey-line" v-if="chosenLine">{{ chosenLine }}</p>
    </template>
  </section>
</template>

<style scoped>
.opening{position:relative;display:grid;place-items:center;isolation:isolate;width:min(1100px,96%);min-height:min(68vh,650px);overflow:hidden;padding:26px;border-radius:18px;color:#fff;text-align:center;background:radial-gradient(ellipse at 50% 28%,#373044,#101018 72%)}
.opening-loading{background:#777;color:#fff;border-radius:0;width:100%;min-height:76vh}.loader{width:min(640px,90%);font:700 clamp(20px,4vw,34px)/1.3 Arial,sans-serif}.loader p{margin:0 0 15px;text-align:left}.bar{height:24px;border:2px solid #f8f8f8;background:#666}.bar span{display:block;height:100%;background:#41c45a;transition:width .18s linear}.mack-interrupt{position:absolute;inset:15% 5% auto;padding:15px;background:#25212deF;animation:pop .25s ease-out}.mack-interrupt span{font-size:12px;font-weight:1000;letter-spacing:.18em;color:#ffd36b}.mack-interrupt p{font-weight:800;font-size:clamp(18px,3vw,28px)}.impact{position:absolute;inset:0;display:grid;place-items:center;background:#17121bcf;animation:flash .16s steps(2) 4}.impact .mack-hand{width:min(420px,70vw);animation:slam .55s cubic-bezier(.15,.8,.25,1) both}.impact span{position:absolute;right:9%;top:15%;font-size:clamp(45px,9vw,100px);font-weight:1000;color:#ffd36b;transform:rotate(11deg);text-shadow:4px 5px #7f2940}.title-reveal h1{font-size:clamp(54px,12vw,130px);line-height:.9;margin:12px 0;color:#ffd36b;text-shadow:0 7px #702744;animation:title-in .7s cubic-bezier(.2,.8,.2,1) both}.title-reveal p,.title-reveal span{font-weight:1000;letter-spacing:.18em}.survey-board{width:min(780px,92%);padding:16px;background:#18366b;border:8px solid #d6a64c;box-shadow:0 0 0 5px #221829,0 18px 50px #0009}.survey-board header{padding:16px;background:#d4a34a;color:#221a16;font-weight:1000;font-size:clamp(20px,4vw,42px);letter-spacing:.1em;transition:background .5s,color .5s}.survey-board header.transformed{background:#dc3561;color:#fff;animation:header-change .7s ease-out}.survey-slots{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding-top:14px}.survey-slots>div{position:relative;display:flex;align-items:center;gap:12px;min-height:100px;padding:14px;background:#f4ead1;color:#231b26;border:4px solid #d6a64c}.survey-slots b{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:#d6a64c}.survey-slots strong{font-size:clamp(16px,3vw,28px);letter-spacing:.2em}.survey-slots span{display:none}.survey-slots .revealed{background:#ffe890;animation:reveal .35s cubic-bezier(.18,.9,.25,1)}.survey-slots .revealed strong{letter-spacing:.05em}.board-smack{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none}.board-smack .mack-hand{position:absolute;right:2%;width:min(330px,50vw);transform:rotate(-15deg);animation:side-slap .6s ease-out both}.board-smack b{position:absolute;right:5%;top:22%;color:#ffdc6b;font-size:clamp(38px,8vw,92px);transform:rotate(12deg);text-shadow:4px 4px #7a263b}.survey-line{position:absolute;bottom:6px;max-width:70ch;margin:0;padding:7px 12px;border-radius:8px;background:#111d;color:#fff;font-weight:750}.reduced-motion *{animation:none!important;transition:none!important}
@keyframes pop{from{transform:scale(.3);opacity:0}to{transform:none;opacity:1}}@keyframes slam{from{transform:translateY(-90vh) rotate(-32deg) scale(1.4)}to{transform:translateY(14vh) rotate(4deg) scale(1)}}@keyframes flash{50%{background:#fff9}}@keyframes title-in{from{opacity:0;transform:scale(.55) rotate(-5deg)}to{opacity:1;transform:none}}@keyframes reveal{from{transform:rotateX(70deg) scale(.75);opacity:.1}to{transform:none;opacity:1}}@keyframes side-slap{from{translate:70vw 0;rotate:-45deg}to{translate:0 0;rotate:-15deg}}@keyframes header-change{50%{letter-spacing:.28em;transform:scale(1.05)}}
@media(max-width:650px){.opening{min-height:65vh;padding:12px}.survey-slots{grid-template-columns:1fr}.survey-slots>div{min-height:68px}.survey-board{padding:9px;border-width:5px}.survey-board header{padding:10px}}
@media(prefers-reduced-motion:reduce){.opening *{animation:none!important;transition:none!important}}
</style>
