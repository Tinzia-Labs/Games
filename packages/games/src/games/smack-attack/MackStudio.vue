<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { announce, cancelSpeech } from '@doot-games/ui'
import MackCharacter from './MackCharacter.vue'
import MackHand from './MackHand.vue'
import OpeningSequence, { type OpeningMode } from './OpeningSequence.vue'
import ScriptedEpisode from './ScriptedEpisode.vue'
import { createMackAudio, type MackSound } from './audio'
import { MACKBACK_BANK, MACK_MADNESS_BANK, QUESTION_BANK, VERIFIED_MACKBACK_BANK, VERIFIED_STARTER_BANK, VERIFIED_MACK_MADNESS_BANK, questionCountsByCategory } from './questions'
import { importQuestionPack } from './content'
import type { Question } from './logic'

const costume = ref<'classic' | 'retro' | 'finale'>('classic')
const expression = ref<'confident' | 'annoyed' | 'laughing' | 'shocked' | 'smug'>('confident')
const voicePreset = ref<'Mack' | 'Deadpan' | 'Big finish'>('Mack')
const talking = ref(false)
const showCharacter = ref(false)
const televisionPresentation = ref(false)
const episodePreview = ref(false)
const openingMode = ref<OpeningMode>('random')
const openingKey = ref(0)
const logoVariant = ref<'classic' | 'block' | 'neon'>('classic')
const kokoroVoice = ref('af_heart')
const voiceMessage = ref('')
const audioMusic = ref(0.42)
const audioNarration = ref(1)
const audioEffects = ref(0.7)
const subtitle = ref('Mack Studio preview')
const questionIndex = ref(0)
const madnessIndex = ref(0)
const importedQuestions = ref<Question[]>([])
const packMessage = ref('')
const questionShelf = ref<'verified-classic' | 'verified-mackback' | 'research-library'>('verified-classic')
const previewPhase = ref('opening')
const audio = createMackAudio()
const shelfQuestions = computed(() => questionShelf.value === 'verified-mackback' ? VERIFIED_MACKBACK_BANK : questionShelf.value === 'research-library' ? [...QUESTION_BANK, ...MACKBACK_BANK] : VERIFIED_STARTER_BANK)
const auditionQuestions = computed(() => [...shelfQuestions.value, ...importedQuestions.value])
const question = computed(() => auditionQuestions.value[questionIndex.value % auditionQuestions.value.length]!)
const madness = computed(() => MACK_MADNESS_BANK[madnessIndex.value % MACK_MADNESS_BANK.length]!)
const voiceCandidates = ['af_heart', 'af_bella', 'af_nicole', 'am_adam', 'am_michael']
const dialogue = [
  'The trivia is loading. The host is not. That part is intentional.',
  'Four answers enter. One leaves with a completely unnecessary explanation.',
  'Mack checked the facts. The facts asked for another supervisor.',
  'Survey says: you were expecting a different show. Excellent instincts.',
  'Please wait while Mack locates the start button he just pressed.',
]
const sounds: MackSound[] = ['theme', 'transition', 'countdown', 'correct', 'incorrect', 'smack', 'slap-room', 'slap-studio', 'slap-soft', 'rewind', 'finale', 'winner']
const animations = ['Opening credits', 'Player introductions', 'Question number', 'Answer countdown', 'Correct answer', 'Incorrect answer', 'Lay the S’Mack', 'MackBack rewind', 'Score transfer', 'Fictional commercial', 'Return of the Mack', 'Mack Madness', 'Winner celebration', 'Closing credits']
let timer: ReturnType<typeof setTimeout> | undefined
function preview(name: string) {
  previewPhase.value = name.toLowerCase().replaceAll(' ', '-')
  subtitle.value = `${name} — animation cue preview`
  if (/rewind|mackbar/i.test(name)) costume.value = 'retro'
  else if (/madness|winner/i.test(name)) costume.value = 'finale'
  else costume.value = 'classic'
  expression.value = /incorrect|smack/i.test(name) ? 'shocked' : /correct|winner/i.test(name) ? 'laughing' : /commercial/i.test(name) ? 'smug' : 'confident'
  audio.play(/rewind|mackbar/i.test(name) ? 'rewind' : /smack/i.test(name) ? 'smack' : /correct/i.test(name) ? 'correct' : /incorrect/i.test(name) ? 'incorrect' : /winner/i.test(name) ? 'winner' : /madness/i.test(name) ? 'finale' : 'transition')
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { previewPhase.value = 'idle' }, 1400)
}
function speak() {
  cancelSpeech()
  talking.value = true
  const settings = voicePreset.value === 'Deadpan' ? { rate: .82, pitch: .5 } : voicePreset.value === 'Big finish' ? { rate: 1.04, pitch: 1.08 } : { rate: .94, pitch: .72 }
  announce(subtitle.value, { ...settings, onDone: () => { talking.value = false } })
}
function previewOpening() {
  previewPhase.value = 'opening-sequence'
  openingKey.value++
}
function randomDialogue() {
  subtitle.value = dialogue[Math.floor(Math.random() * dialogue.length)]!
  speak()
}
async function playKokoroCandidate() {
  const path = `/audio/smack-attack/voices/${kokoroVoice.value}.wav`
  const played = await audio.playVoiceAsset(path)
  voiceMessage.value = played ? `Played local Kokoro clip: ${kokoroVoice.value}` : `No local sample found at ${path}. Generate voice auditions with scripts/generate-mack-voice-auditions.py.`
}
function previewMadness(index = madnessIndex.value + 1) {
  madnessIndex.value = (index + MACK_MADNESS_BANK.length) % MACK_MADNESS_BANK.length
  preview('Mack Madness')
}
async function loadPack(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const result = importQuestionPack(JSON.parse(await file.text()), auditionQuestions.value.map((item) => item.id))
    if (result.errors.length) packMessage.value = result.errors.join(' ')
    else { importedQuestions.value = result.questions; questionIndex.value = 0; packMessage.value = `Loaded ${result.questions.length} questions for audition; ${result.duplicates.length} duplicates were skipped. Imported items remain unverified.` }
  } catch { packMessage.value = 'That file is not valid JSON.' }
  input.value = ''
}
onBeforeUnmount(() => { if (timer) clearTimeout(timer); cancelSpeech(); audio.stop() })
watch(questionShelf, () => { questionIndex.value = 0 })
watch([audioMusic, audioNarration, audioEffects], ([music, narration, effects]) => audio.setVolumes({ music, narration, effects }), { immediate: true })
</script>

<template>
  <main class="studio" :class="`demo-${previewPhase}`">
    <header><div><p class="eyebrow">DEVELOPMENT PREVIEW</p><h1>Mack Studio</h1></div><span>Independent production bench</span></header>
    <section class="stage" :class="{ television: televisionPresentation, 'logo-block': logoVariant === 'block', 'logo-neon': logoVariant === 'neon' }">
      <ScriptedEpisode v-if="episodePreview" :music-volume="audioMusic" :narration-volume="audioNarration" :effects-volume="audioEffects" />
      <template v-else>
      <div class="film" />
      <p class="cue">{{ previewPhase.replaceAll('-', ' ').toUpperCase() }}</p>
      <OpeningSequence v-if="previewPhase === 'opening-sequence'" :key="openingKey" :mode="openingMode" :music-volume="audioMusic" :narration-volume="audioNarration" :effects-volume="audioEffects" />
      <MackCharacter v-if="showCharacter && previewPhase !== 'opening-sequence'" :state="costume" :expression="expression" :talking="talking" :reaction="/smack/.test(previewPhase) ? 'smack' : /winner|correct/.test(previewPhase) ? 'win' : 'idle'" :subtitle="subtitle" />
      <div v-if="previewPhase === 'mack-madness'" class="madness-preview"><MackHand /><p>RETURN OF THE…</p><h2>MACK MADNESS</h2><strong>{{ madness.item }}</strong><div>{{ madness.trueLabel }} <b>OR</b> {{ madness.falseLabel }}</div><small>{{ madness.verificationStatus }} · {{ madness.provenance?.[0]?.url ?? 'No source review recorded' }}</small><div><button @click="previewMadness(madnessIndex - 1)">Previous challenge</button><button @click="previewMadness(madnessIndex + 1)">Next challenge</button></div></div>
      <template v-else-if="previewPhase !== 'opening-sequence'">
        <div class="logo-sample" :class="logoVariant"><span v-if="logoVariant === 'block'">S’MACK<br />ATTACK</span><span v-else-if="logoVariant === 'neon'">S’MACK ATTACK</span><span v-else>S’Mack Attack!</span></div>
        <h2>{{ question.title ?? question.prompt }}</h2>
        <div class="choice-preview"><span v-for="(choice, i) in question.choices" :key="i" :class="{ answer: i === question.correct }">{{ String.fromCharCode(65 + i) }} · {{ choice }}</span></div>
        <div class="film-count">{{ questionIndex + 1 }} / {{ QUESTION_BANK.length }} classic · {{ MACKBACK_BANK.length }} MackBack · {{ VERIFIED_MACK_MADNESS_BANK.length }} verified Mack Madness of {{ MACK_MADNESS_BANK.length }}</div>
      </template>
      </template>
    </section>
    <section class="controls">
      <fieldset><legend>Character rig and voice</legend><label><input v-model="showCharacter" type="checkbox" /> Show optional Mack rig (hidden by default in gameplay)</label><label>Costume <select v-model="costume"><option value="classic">Classic</option><option value="retro">Retro</option><option value="finale">Finale</option></select></label><label>Expression <select v-model="expression"><option value="confident">Confident</option><option value="annoyed">Annoyed</option><option value="laughing">Laughing</option><option value="shocked">Shocked</option><option value="smug">Smug</option></select></label><label>Browser fallback preset <select v-model="voicePreset"><option>Mack</option><option>Deadpan</option><option>Big finish</option></select></label><button @click="talking = !talking">{{ talking ? 'Stop lip sync' : 'Preview lip sync' }}</button><button @click="subtitle = 'That is a truly remarkable answer. I will pretend I expected it.'; speak()">Narrate a sample line</button><label>Local Kokoro candidate <select v-model="kokoroVoice"><option v-for="voice in voiceCandidates" :key="voice">{{ voice }}</option></select></label><button @click="playKokoroCandidate">Audition Kokoro sample</button><p role="status">{{ voiceMessage }}</p></fieldset>
      <fieldset><legend>Opening concepts</legend><label>Randomized intro mode <select v-model="openingMode"><option value="random">Random concept</option><option value="loading">Fake trivia loading screen</option><option value="survey">Survey board bait-and-switch</option></select></label><button @click="previewOpening">Play full opening</button><label>Unfinalized logo study <select v-model="logoVariant"><option value="classic">Warm wordmark</option><option value="block">Stacked block title</option><option value="neon">Neon title</option></select></label><button @click="randomDialogue">Play randomized Mack line</button><button @click="televisionPresentation = !televisionPresentation">{{ televisionPresentation ? 'Hide TV framing' : 'Full TV gameplay view' }}</button><button @click="episodePreview = !episodePreview">{{ episodePreview ? 'Exit scripted episode' : 'Play continuous scripted episode' }}</button></fieldset>
      <fieldset><legend>Animation cues</legend><div class="grid"> <button v-for="name in animations" :key="name" @click="name === 'Mack Madness' ? previewMadness(0) : preview(name)">{{ name }}</button></div><div class="row"><button @click="audio.play('slap-soft')">Soft slap</button><button @click="audio.play('slap-room')">Room slap</button><button @click="audio.play('slap-studio')">Studio slap</button></div></fieldset>
      <fieldset><legend>Question audition</legend><label>Library <select v-model="questionShelf"><option value="verified-classic">Verified classic starter</option><option value="verified-mackback">Verified MackBack</option><option value="research-library">Research library (unverified items marked)</option></select></label><div class="row"><button @click="questionIndex = (questionIndex + auditionQuestions.length - 1) % auditionQuestions.length">Previous</button><select v-model.number="questionIndex"><option v-for="(item, i) in auditionQuestions" :key="item.id" :value="i">{{ String(i + 1).padStart(3, '0') }} · {{ item.category }} · {{ item.verificationStatus }} — {{ item.prompt }}</option></select><button @click="questionIndex = (questionIndex + 1) % auditionQuestions.length">Next</button></div><p>{{ question.explanation }}</p><p class="verified">{{ question.verificationStatus }} · {{ question.provenance?.map((source) => source.url).join(' · ') || 'No source review recorded' }}</p><label class="pack">Import rights-confirmed question pack <input type="file" accept="application/json,.json" @change="loadPack" /></label><p role="status">{{ packMessage }}</p></fieldset>
      <fieldset><legend>Music and sound effects</legend><div class="grid"> <button v-for="sound in sounds" :key="sound" @click="audio.play(sound)">{{ sound }}</button></div><label>Music <input v-model.number="audioMusic" type="range" min="0" max="1" step=".05" /></label><label>Narration <input v-model.number="audioNarration" type="range" min="0" max="1" step=".05" /></label><label>Effects <input v-model.number="audioEffects" type="range" min="0" max="1" step=".05" /></label></fieldset>
      <fieldset><legend>Content verification counts</legend><div v-for="(count, category) in questionCountsByCategory" :key="category" class="count-row"><b>{{ category }}</b><span>{{ count.verified }} verified · {{ count.unverified }} unverified</span></div><p>Only source-verified questions and Mack Madness prompts are eligible for production gameplay.</p></fieldset>
    </section>
    <p class="note">Runs without a multiplayer room. Local synthesis and browser speech use no external AI service.</p>
  </main>
</template>

<style scoped>
.studio{max-width:1150px;margin:auto;padding:22px;color:#F5F7F8;background:#181F24;border-radius:22px;font:500 14px/1.45 system-ui,sans-serif}.studio header,.row{display:flex;align-items:center;justify-content:space-between;gap:12px}.studio h1{margin:0;font-size:34px}.eyebrow,.cue{color:#FFB83D;font-size:11px;font-weight:900;letter-spacing:.18em}.stage{position:relative;overflow:hidden;display:grid;justify-items:center;gap:10px;min-height:420px;margin:18px 0;padding:20px;border-radius:18px;background:radial-gradient(ellipse at 50% 25%,#26343B,#101518 75%);text-align:center}.film{position:absolute;inset:0;pointer-events:none;opacity:.18;background:repeating-linear-gradient(0deg,transparent 0 3px,#000 4px 5px)}.stage>*:not(.film){z-index:1}.stage h2{max-width:36ch;margin:0;font-size:clamp(22px,3vw,36px)}.choice-preview{display:grid;grid-template-columns:1fr 1fr;gap:7px;width:min(780px,100%)}.choice-preview span{padding:8px;border-radius:9px;background:#fff2}.choice-preview .answer{outline:2px solid #36C98F}.film-count,.note{color:#A1AEB6}.controls{display:grid;grid-template-columns:1fr 1.5fr;gap:12px}.controls fieldset{min-width:0;padding:14px;border:1px solid #fff3;border-radius:12px}.controls legend{color:#FFB83D;font-weight:900}.controls label{display:inline-flex;flex-direction:column;gap:4px;margin:6px 10px 6px 0}.controls select,.controls button{max-width:100%;padding:8px 10px;border:1px solid #fff3;border-radius:8px;background:#222B32;color:#fff;font:inherit}.controls button{cursor:pointer}.controls button:hover{background:#34434B}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.grid button{text-transform:capitalize}.row select{flex:1}.note{font-size:12px}@media(max-width:750px){.controls{grid-template-columns:1fr}.choice-preview{grid-template-columns:1fr}.studio header{align-items:flex-start;flex-direction:column}}
.pack{display:flex;align-items:center;gap:8px;margin-top:10px;color:#FFB83D}.pack input{max-width:100%;font:inherit;color:#fff}.controls fieldset>p[role=status]{min-height:1.4em;color:#A1AEB6;font-size:12px}.verified{overflow-wrap:anywhere;color:#A1AEB6;font-size:11px}
.stage.television{border:clamp(9px,2vw,22px) solid #202A30;border-radius:34px;box-shadow:inset 0 0 0 3px #aaa2,0 15px 45px #000b;background:radial-gradient(ellipse at 50% 25%,#26343B,#101518 75%);min-height:470px}.stage.television:after{content:'MACK STUDIO · TV PRESENTATION STUDY';position:absolute;bottom:7px;left:50%;translate:-50% 0;color:#fff7;font-size:9px;font-weight:900;letter-spacing:.16em}.logo-sample{max-width:90%;font-size:clamp(38px,8vw,82px);font-weight:1000;line-height:.9;letter-spacing:-.06em;color:#FFB83D;text-shadow:0 5px #702744}.logo-sample.block{padding:10px 22px;border:5px solid #FFB83D;background:#d8325b;color:#fff;letter-spacing:.05em;transform:rotate(-3deg)}.logo-sample.neon{color:#fff;text-shadow:0 0 8px #20D6CD,0 0 24px #20D6CD,0 0 40px #FFB83D;letter-spacing:.12em}.madness-preview{position:relative;z-index:1;display:grid;justify-items:center;gap:8px;padding:14px}.madness-preview .mack-hand{position:absolute;right:-50px;top:-70px;width:150px;opacity:.28;rotate:15deg}.madness-preview p{margin:0;color:#FFB83D;letter-spacing:.18em;font-weight:900}.madness-preview h2{color:#FFB83D}.madness-preview strong{font-size:clamp(28px,5vw,54px)}.madness-preview small{max-width:65ch;overflow-wrap:anywhere;color:#A1AEB6}.madness-preview>div{display:flex;gap:8px}.count-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid #fff2;font-size:12px}.count-row span{white-space:nowrap;color:#A1AEB6}.controls input[type=range]{accent-color:#FFB83D}.studio .opening{width:100%;min-height:330px;border-radius:10px}.studio .opening-loading{min-height:330px}.controls fieldset>label:has(input[type=checkbox]){display:flex;flex-direction:row;align-items:center}.controls fieldset>p{color:#A1AEB6;font-size:12px}
</style>
