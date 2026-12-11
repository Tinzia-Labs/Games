<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import MackCharacter from './MackCharacter.vue'
import MackContentReview from './MackContentReview.vue'
import MackHand from './MackHand.vue'
import OpeningSequence, { type OpeningMode } from './OpeningSequence.vue'
import ScriptedEpisode from './ScriptedEpisode.vue'
import { createMackAudio, type MackSound } from './audio'
import { MACKBACK_BANK, MACK_MADNESS_BANK, QUESTION_BANK, VERIFIED_MACKBACK_BANK, VERIFIED_STARTER_BANK, VERIFIED_MACK_MADNESS_BANK, questionCountsByCategory } from './questions'
import { importQuestionPack } from './content'
import { FICTIONAL_COMMERCIALS, RANDOMIZED_MACK_LINES, pickRandom } from './productionContent'
import { CONTEXTUAL_DIALOGUE, GAMEPLAY_SITUATIONS, nextContextualDialogue, type GameplaySituation } from './contextualDialogue'
import { pickOpening, readReplayMemory, rememberEpisode } from './replayMemory'
import type { Question } from './logic'

const costume = ref<'classic' | 'retro' | 'finale'>('classic')
const expression = ref<'confident' | 'annoyed' | 'laughing' | 'shocked' | 'smug'>('confident')
const talking = ref(false)
const showCharacter = ref(false)
const televisionPresentation = ref(false)
const episodePreview = ref(false)
const openingMode = ref<OpeningMode>('random')
const activeOpeningMode = ref<Exclude<OpeningMode, 'random'>>('loading')
const openingKey = ref(0)
const logoVariant = ref<'classic' | 'block' | 'neon'>('classic')
const dialoguePreviewVisible = ref(false)
type VoiceAudition = {
  id: string
  voiceId: string
  voiceName: string
  lineId: string
  lineNumber: number
  text: string
  engine: string
  model: string
  speaker: string | null
  audio: string
  delivery: string
  rightsStatus: string
  generationSettings?: {
    seed: number
    device: string
    dtype: string
    attentionImplementation: string
    stochasticParameters: string
    libraryVersions: Record<string, string | null>
    voiceDesignPrompt: string | null
  }
}
type VoiceIdentityAudit = {
  status: string
  report?: string
  model?: string
  device?: string
  humanReviewRequired?: boolean
}
type VoiceAuditionManifest = {
  format: 'mack-studio-voice-auditions'
  version: number
  normalization: { targetIntegratedLufs: number; samplePeakCeilingDbfs: number }
  identityAudit?: VoiceIdentityAudit
  items: VoiceAudition[]
}
type IdentityAuditReport = {
  comparisons: Array<{
    engine: string
    voiceA: string
    voiceB: string
    matchingLines: number
    meanCosineSimilarity: number | null
    screeningResult: string
  }>
  thresholds: { warning: string }
}
const voiceManifest = ref<VoiceAuditionManifest | null>(null)
const identityAuditReport = ref<IdentityAuditReport | null>(null)
const voiceMessage = ref('Looking for local model audition files…')
const auditionVolume = ref(1)
const audioMusic = ref(0.42)
const audioNarration = ref(1)
const audioEffects = ref(0.7)
const subtitle = ref('Mack Studio preview')
const questionIndex = ref(0)
const madnessIndex = ref(0)
const importedQuestions = ref<Question[]>([])
const packMessage = ref('')
const questionShelf = ref<'verified-classic' | 'verified-mackback' | 'research-library'>('verified-classic')
const commercialIndex = ref(0)
const commercial = computed(() => FICTIONAL_COMMERCIALS[commercialIndex.value]!)
const gameplaySituation = ref<GameplaySituation>('all-correct')
const dialogueLines = computed(() => CONTEXTUAL_DIALOGUE[gameplaySituation.value])
const contextualLine = ref<{ id: string; assetId: string; text: string } | null>(null)
const contextualLineIds = new Set<string>()
const inventoryRows = computed(() => Object.entries(questionCountsByCategory).sort(([a], [b]) => a.localeCompare(b)))
const inventoryTotals = computed(() => inventoryRows.value.reduce((total, [, row]) => ({ verified: total.verified + row.verified, unverified: total.unverified + row.unverified, reviewed: total.reviewed + row.reviewed, total: total.total + row.total, target: total.target + row.target }), { verified: 0, unverified: 0, reviewed: 0, total: 0, target: 0 }))
const commercialIcon = computed(() => ({ drawer: '🍪', pickle: '🥒', sock: '🧦', vacuum: '🧹', seltzer: '🥫', drops: '👁️', remote: '📺', lid: '🥡' }[commercial.value.visual]))
const previewPhase = ref('opening')
const audio = createMackAudio()
const shelfQuestions = computed(() => questionShelf.value === 'verified-mackback' ? VERIFIED_MACKBACK_BANK : questionShelf.value === 'research-library' ? [...QUESTION_BANK, ...MACKBACK_BANK] : VERIFIED_STARTER_BANK)
const auditionQuestions = computed(() => [...shelfQuestions.value, ...importedQuestions.value])
const question = computed(() => auditionQuestions.value[questionIndex.value % auditionQuestions.value.length]!)
const madness = computed(() => MACK_MADNESS_BANK[madnessIndex.value % MACK_MADNESS_BANK.length]!)
const voiceGroups = computed(() => {
  const items = voiceManifest.value?.items ?? []
  const personalities: Record<string, string> = {
    smartass: 'The Smartass',
    showman: 'The Showman',
    'radio-veteran': 'The Radio Veteran',
    comedian: 'The Comedian',
    'loose-cannon': 'The Loose Cannon',
  }
  const candidates = new Map<string, VoiceAudition[]>()
  for (const item of items) {
    const key = `${item.voiceId}::${item.engine}`
    candidates.set(key, [...(candidates.get(key) ?? []), item])
  }
  return [...candidates].map(([id, samples]) => ({
    id,
    name: `${personalities[samples[0]?.voiceId ?? ''] ?? samples[0]?.voiceName ?? 'Voice candidate'} · ${samples[0]?.engine ?? ''}`,
    samples: samples.sort((a, b) => a.lineNumber - b.lineNumber),
  }))
})
type VoiceReview = { shortlisted: boolean; favorite: boolean; rating: number | null }
const voiceReviews = ref<Record<string, VoiceReview>>({})
const compareVoiceIds = ref<string[]>([])
const comparedVoices = computed(() => voiceGroups.value.filter((voice) => compareVoiceIds.value.includes(voice.id)))
const sounds: MackSound[] = ['theme', 'transition', 'countdown', 'correct', 'incorrect', 'smack', 'slap-room', 'slap-studio', 'slap-soft', 'rewind', 'commercial', 'jingle-drawer', 'jingle-pickle', 'jingle-socks', 'jingle-crumbs', 'jingle-seltzer', 'jingle-drops', 'jingle-remote', 'jingle-lid', 'jingle-cables', 'jingle-excuse', 'jingle-crunch', 'jingle-coupon', 'jingle-alibi', 'jingle-queue', 'jingle-receipt', 'jingle-pardon', 'jingle-meeting', 'jingle-museum', 'jingle-pantry', 'finale', 'winner']
const animations = ['Opening credits', 'Player introductions', 'Question number', 'Answer countdown', 'Correct answer', 'Incorrect answer', 'Lay the S’Mack', 'MackBack rewind', 'Score transfer', 'Fictional commercial', 'Return of the Mack', 'Mack Madness', 'Winner celebration', 'Closing credits']
let timer: ReturnType<typeof setTimeout> | undefined
let voicePlaybackToken = 0
let currentVoicePlayer: HTMLAudioElement | undefined
let finishCurrentVoiceClip: (() => void) | undefined
function saveVoiceReview(id: string, patch: Partial<VoiceReview>) {
  const current = voiceReviews.value[id] ?? { shortlisted: false, favorite: false, rating: null }
  voiceReviews.value[id] = { ...current, ...patch }
  try { localStorage.setItem('mack-studio-voice-reviews-v1', JSON.stringify(voiceReviews.value)) } catch { /* Private preferences remain usable for this visit. */ }
}
function toggleCompare(id: string) {
  if (compareVoiceIds.value.includes(id)) compareVoiceIds.value = compareVoiceIds.value.filter((item) => item !== id)
  else if (compareVoiceIds.value.length < 4) compareVoiceIds.value = [...compareVoiceIds.value, id]
}
function stopVoiceSequence() {
  voicePlaybackToken++
  if (currentVoicePlayer) {
    currentVoicePlayer.onended = null
    currentVoicePlayer.onerror = null
    currentVoicePlayer.pause()
    currentVoicePlayer = undefined
  }
  finishCurrentVoiceClip?.()
  finishCurrentVoiceClip = undefined
}
async function playVoiceSequence(voice: (typeof voiceGroups.value)[number]) {
  stopVoiceSequence()
  const token = voicePlaybackToken
  voiceMessage.value = `Playing all ${voice.samples.length} lines · ${voice.name}`
  for (let index = 0; index < voice.samples.length; index++) {
    if (token !== voicePlaybackToken) return
    const sample = voice.samples[index]!
    voiceMessage.value = `Line ${index + 1} of ${voice.samples.length} · ${sample.engine} · ${sample.text}`
    const player = new Audio(`/api/dev/mack-studio/auditions/${sample.audio}`)
    currentVoicePlayer = player
    player.volume = auditionVolume.value
    await new Promise<void>((resolve) => {
      const finish = () => {
        player.onended = null
        player.onerror = null
        if (currentVoicePlayer === player) currentVoicePlayer = undefined
        if (finishCurrentVoiceClip === finish) finishCurrentVoiceClip = undefined
        resolve()
      }
      finishCurrentVoiceClip = finish
      player.onended = finish
      player.onerror = finish
      void player.play().catch(finish)
    })
  }
  if (token === voicePlaybackToken) {
    currentVoicePlayer = undefined
    voiceMessage.value = `Finished all ${voice.samples.length} audition lines · ${voice.name}`
  }
}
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
function previewOpening() {
  const memory = readReplayMemory('studio-opening')
  activeOpeningMode.value = openingMode.value === 'random' ? pickOpening(memory.openings) : openingMode.value
  rememberEpisode('studio-opening', memory, { opening: activeOpeningMode.value })
  previewPhase.value = 'opening-sequence'
  openingKey.value++
}
async function randomDialogue() {
  subtitle.value = pickRandom(RANDOMIZED_MACK_LINES)
  dialoguePreviewVisible.value = true
  voiceMessage.value = 'Random dialogue text preview. Speech generation is paused until you select Mack’s voice.'
}
function previewSituation() {
  contextualLine.value = nextContextualDialogue(gameplaySituation.value, contextualLineIds)
  subtitle.value = contextualLine.value.text
  dialoguePreviewVisible.value = true
  previewPhase.value = 'contextual-dialogue'
  voiceMessage.value = `Script preview only · ${contextualLine.value.assetId}. Audio generation waits for Mack’s voice selection.`
}
function previewCommercial() {
  previewPhase.value = 'commercial-sketch'
  dialoguePreviewVisible.value = false
  subtitle.value = `${commercial.value.brand} · ${commercial.value.tagline}`
  audio.play(commercial.value.jingle)
  voiceMessage.value = `Three-scene comedy sketch · original jingle ${commercial.value.jingle}. Script is text-only until voice selection.`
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
onMounted(async () => {
  try {
    const response = await fetch('/api/dev/mack-studio/auditions/manifest.json', { cache: 'no-store' })
    if (!response.ok) throw new Error('manifest not found')
    const manifest = await response.json() as VoiceAuditionManifest
    if (manifest.format !== 'mack-studio-voice-auditions' || !Array.isArray(manifest.items)) throw new Error('invalid manifest')
    voiceManifest.value = manifest
    try {
      const saved = localStorage.getItem('mack-studio-voice-reviews-v1')
      if (saved) {
        const parsed: unknown = JSON.parse(saved)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) voiceReviews.value = parsed as Record<string, VoiceReview>
      }
    } catch { voiceReviews.value = {} }
    if (manifest.identityAudit?.report) {
      const auditResponse = await fetch(`/api/dev/mack-studio/auditions/${manifest.identityAudit.report}`, { cache: 'no-store' })
      if (auditResponse.ok) identityAuditReport.value = await auditResponse.json() as IdentityAuditReport
    }
    voiceMessage.value = `${manifest.items.length} local audition clips loaded. All clips are identified by their actual model and engine.`
  } catch {
    voiceMessage.value = 'No local expressive-model clips are loaded yet. Studio will not substitute Kokoro or browser speech.'
  }
})
onBeforeUnmount(() => { if (timer) clearTimeout(timer); stopVoiceSequence(); talking.value = false; audio.stop() })
watch(questionShelf, () => { questionIndex.value = 0 })
watch([audioMusic, audioNarration, audioEffects], ([music, narration, effects]) => audio.setVolumes({ music, narration, effects }), { immediate: true })
watch(auditionVolume, (volume) => {
  if (currentVoicePlayer) currentVoicePlayer.volume = volume
  if (typeof document !== 'undefined') document.querySelectorAll<HTMLAudioElement>('.voice-auditions audio').forEach((player) => { player.volume = volume })
})
</script>

<template>
  <main class="studio" :class="`demo-${previewPhase}`">
    <header><div><p class="eyebrow">PRIVATE VOICE & SHOW AUDITIONS</p><h1>Mack Studio</h1></div><span>Independent production bench</span></header>
    <section class="stage" :class="{ television: televisionPresentation, 'logo-block': logoVariant === 'block', 'logo-neon': logoVariant === 'neon' }">
      <ScriptedEpisode v-if="episodePreview" :music-volume="audioMusic" :narration-volume="audioNarration" :effects-volume="audioEffects" />
      <template v-else>
      <div class="film" />
      <p class="cue">{{ previewPhase.replaceAll('-', ' ').toUpperCase() }}</p>
      <OpeningSequence v-if="previewPhase === 'opening-sequence'" :key="openingKey" :mode="activeOpeningMode" :music-volume="audioMusic" :narration-volume="audioNarration" :effects-volume="audioEffects" />
      <MackCharacter v-if="showCharacter && previewPhase !== 'opening-sequence'" :state="costume" :expression="expression" :talking="talking" :reaction="/smack/.test(previewPhase) ? 'smack' : /winner|correct/.test(previewPhase) ? 'win' : 'idle'" :subtitle="subtitle" />
      <p v-if="dialoguePreviewVisible && previewPhase !== 'opening-sequence'" class="dialogue-preview">“{{ subtitle }}”</p>
      <div v-else-if="previewPhase === 'commercial-sketch'" class="studio-commercial-sketch" :class="`art-${commercial.visual}`"><span>{{ commercialIcon }}</span><strong>{{ commercial.brand }}</strong><b>{{ commercial.tagline }}</b><div v-for="(beat, index) in commercial.beats" :key="index" class="commercial-beat"><small>SCENE {{ index + 1 }} · {{ beat.scene }}</small><p>{{ beat.line }}</p><code>mack.ad.{{ commercial.id }}.beat-{{ String(index + 1).padStart(2, '0') }}</code></div></div>
      <div v-if="previewPhase === 'mack-madness'" class="madness-preview"><MackHand /><p>RETURN OF THE…</p><h2>MACK MADNESS</h2><strong>{{ madness.item }}</strong><div>{{ madness.trueLabel }} <b>OR</b> {{ madness.falseLabel }}</div><small>{{ madness.verificationStatus }} · {{ madness.provenance?.[0]?.url ?? 'No source review recorded' }}</small><div><button @click="previewMadness(madnessIndex - 1)">Previous challenge</button><button @click="previewMadness(madnessIndex + 1)">Next challenge</button></div></div>
      <template v-else-if="previewPhase !== 'opening-sequence' && previewPhase !== 'commercial-sketch' && previewPhase !== 'contextual-dialogue'">
        <div class="logo-sample" :class="logoVariant"><span v-if="logoVariant === 'block'">TRIVIA<br />TAKEDOWN</span><span v-else-if="logoVariant === 'neon'">TRIVIA TAKEDOWN</span><span v-else>Trivia Takedown</span></div>
        <h2>{{ question.title ?? question.prompt }}</h2>
        <div class="choice-preview"><span v-for="(choice, i) in question.choices" :key="i" :class="{ answer: i === question.correct }">{{ String.fromCharCode(65 + i) }} · {{ choice }}</span></div>
        <div class="film-count">{{ questionIndex + 1 }} / {{ QUESTION_BANK.length }} classic · {{ MACKBACK_BANK.length }} MackBack · {{ VERIFIED_MACK_MADNESS_BANK.length }} verified Mack Madness of {{ MACK_MADNESS_BANK.length }}</div>
      </template>
      </template>
    </section>
    <section class="controls">
      <fieldset class="voice-auditions">
        <legend>Expressive voice auditions</legend>
        <p class="verified">Qwen3-TTS VoiceDesign · Qwen3-TTS CustomVoice · Chatterbox Turbo · private authenticated audition cache. ElevenLabs v4 skipped: no configured API key.</p>
        <label>Audition playback volume <input v-model.number="auditionVolume" type="range" min="0" max="1" step=".05" /></label>
        <p role="status">{{ voiceMessage }}</p>
        <p class="audit-status">Voice identity audit: {{ voiceManifest?.identityAudit?.status ?? 'not run; matching lines are required before candidates can be described as distinct' }}<span v-if="voiceManifest?.identityAudit?.humanReviewRequired"> · Human listening review required</span></p>
        <ul v-if="identityAuditReport" class="identity-results"><li v-for="(pair, index) in identityAuditReport.comparisons" :key="`${pair.engine}-${index}`"><b>{{ pair.engine }}</b> · {{ pair.voiceA }} vs {{ pair.voiceB }} · mean similarity {{ pair.meanCosineSimilarity ?? 'n/a' }} across {{ pair.matchingLines }} matching lines · {{ pair.screeningResult }}</li></ul>
        <small v-if="identityAuditReport" class="audit-warning">{{ identityAuditReport.thresholds.warning }}</small>
        <div v-if="comparedVoices.length" class="voice-comparison" aria-live="polite">
          <strong>Side-by-side comparison · {{ comparedVoices.length }} of 4</strong>
          <div class="comparison-grid"><div v-for="voice in comparedVoices" :key="voice.id"><b>{{ voice.name }}</b><span>{{ voice.samples.length }} lines · {{ [...new Set(voice.samples.map(sample => sample.model))].join(', ') }}</span><button type="button" @click="playVoiceSequence(voice)">Play all lines</button></div></div>
        </div>
        <div v-for="voice in voiceGroups" :key="voice.id" class="voice-card">
          <div class="voice-card-title"><b>{{ voice.name }}</b><span>{{ voice.samples.length }} clips</span></div>
          <div class="voice-review-controls">
            <button type="button" :aria-pressed="!!voiceReviews[voice.id]?.favorite" @click="saveVoiceReview(voice.id,{favorite: !voiceReviews[voice.id]?.favorite})">{{ voiceReviews[voice.id]?.favorite ? '★ Favorite' : '☆ Favorite' }}</button>
            <label><input type="checkbox" :checked="!!voiceReviews[voice.id]?.shortlisted" @change="saveVoiceReview(voice.id,{shortlisted: ($event.target as HTMLInputElement).checked})" /> Shortlist</label>
            <label>Rating <select :value="voiceReviews[voice.id]?.rating ?? ''" @change="saveVoiceReview(voice.id,{rating: ($event.target as HTMLSelectElement).value ? Number(($event.target as HTMLSelectElement).value) : null})"><option value="">Unrated</option><option v-for="rating in 5" :key="rating" :value="rating">{{ rating }} / 5</option></select></label>
            <label><input type="checkbox" :checked="compareVoiceIds.includes(voice.id)" :disabled="!compareVoiceIds.includes(voice.id) && compareVoiceIds.length >= 4" @change="toggleCompare(voice.id)" /> Compare</label>
            <button type="button" @click="playVoiceSequence(voice)">▶ Play all {{ voice.samples.length }} lines</button>
          </div>
          <p v-if="!voice.samples.length" class="verified">Waiting for local model renders</p>
          <article v-for="sample in voice.samples" :key="sample.id" class="voice-sample">
            <div><b>{{ sample.engine }}</b> · <code>{{ sample.model }}</code><span v-if="sample.speaker"> · speaker {{ sample.speaker }}</span></div>
            <p>{{ sample.text }}</p><small>{{ sample.delivery }} · {{ sample.rightsStatus }}</small>
            <small v-if="sample.generationSettings?.voiceDesignPrompt">VoiceDesign prompt: {{ sample.generationSettings.voiceDesignPrompt }}</small>
            <small v-if="sample.generationSettings">Seed {{ sample.generationSettings.seed }} · {{ sample.generationSettings.device }} / {{ sample.generationSettings.dtype }} · {{ sample.generationSettings.attentionImplementation }} · {{ sample.generationSettings.stochasticParameters }} · {{ Object.entries(sample.generationSettings.libraryVersions).filter(([, version]) => version).map(([name, version]) => `${name} ${version}`).join(', ') }}</small>
            <audio controls preload="none" :src="`/api/dev/mack-studio/auditions/${sample.audio}`" @play="stopVoiceSequence(); ($event.target as HTMLAudioElement).volume = auditionVolume" />
          </article>
        </div>
      </fieldset>
      <fieldset><legend>Opening, contextual dialogue and commercial auditions</legend><label>Randomized intro mode <select v-model="openingMode"><option value="random">Random concept</option><option value="loading">Fake trivia loading screen</option><option value="survey">Survey board bait-and-switch</option></select></label><button @click="previewOpening">Play full opening</button><label>Unfinalized logo study <select v-model="logoVariant"><option value="classic">Warm wordmark</option><option value="block">Stacked block title</option><option value="neon">Neon title</option></select></label><button @click="randomDialogue">Preview randomized Mack line</button><label>Gameplay situation <select v-model="gameplaySituation"><option v-for="situation in GAMEPLAY_SITUATIONS" :key="situation" :value="situation">{{ situation.replaceAll('-', ' ') }}</option></select></label><button @click="previewSituation">Preview contextual reaction</button><p v-if="contextualLine" class="asset-id"><code>{{ contextualLine.assetId }}</code> · {{ contextualLine.text }}</p><ul class="script-preview"><li v-for="line in dialogueLines" :key="line.id"><code>{{ line.assetId }}</code><span>{{ line.text }}</span></li></ul><label>Fictional commercial <select v-model.number="commercialIndex"><option v-for="(item, index) in FICTIONAL_COMMERCIALS" :key="item.id" :value="index">{{ item.brand }}</option></select></label><p>{{ commercial.tagline }} {{ commercial.copy }}</p><button @click="previewCommercial">Preview three-scene sketch and jingle</button><ol class="script-preview"><li v-for="(beat, index) in commercial.beats" :key="index"><code>mack.ad.{{ commercial.id }}.beat-{{ String(index + 1).padStart(2, '0') }}</code><span><b>{{ beat.scene }}</b> · {{ beat.line }}</span></li></ol><button @click="televisionPresentation = !televisionPresentation">{{ televisionPresentation ? 'Hide TV framing' : 'Full TV gameplay view' }}</button><button @click="episodePreview = !episodePreview">{{ episodePreview ? 'Exit scripted episode' : 'Play continuous scripted episode' }}</button></fieldset>
      <fieldset><legend>Animation cues</legend><div class="grid"> <button v-for="name in animations" :key="name" @click="name === 'Mack Madness' ? previewMadness(0) : preview(name)">{{ name }}</button></div><div class="row"><button @click="audio.play('slap-soft')">Soft slap</button><button @click="audio.play('slap-room')">Room slap</button><button @click="audio.play('slap-studio')">Studio slap</button></div></fieldset>
      <fieldset><legend>Question audition</legend><label>Library <select v-model="questionShelf"><option value="verified-classic">Verified classic starter</option><option value="verified-mackback">Verified MackBack</option><option value="research-library">Research library (unverified items marked)</option></select></label><div class="row"><button @click="questionIndex = (questionIndex + auditionQuestions.length - 1) % auditionQuestions.length">Previous</button><select v-model.number="questionIndex"><option v-for="(item, i) in auditionQuestions" :key="item.id" :value="i">{{ String(i + 1).padStart(3, '0') }} · {{ item.category }} · {{ item.verificationStatus }} — {{ item.prompt }}</option></select><button @click="questionIndex = (questionIndex + 1) % auditionQuestions.length">Next</button></div><p>{{ question.explanation }}</p><p class="verified">{{ question.verificationStatus }} · {{ question.provenance?.map((source) => source.url).join(' · ') || 'No source review recorded' }}</p><label class="pack">Import rights-confirmed question pack <input type="file" accept="application/json,.json" @change="loadPack" /></label><p role="status">{{ packMessage }}</p></fieldset>
      <fieldset><legend>Music and sound effects</legend><div class="grid"> <button v-for="sound in sounds" :key="sound" @click="audio.play(sound)">{{ sound }}</button></div><label>Music <input v-model.number="audioMusic" type="range" min="0" max="1" step=".05" /></label><label>Narration <input v-model.number="audioNarration" type="range" min="0" max="1" step=".05" /></label><label>Effects <input v-model.number="audioEffects" type="range" min="0" max="1" step=".05" /></label></fieldset>
      <fieldset class="inventory"><legend>Complete content inventory · {{ inventoryTotals.total }} / {{ inventoryTotals.target }} target</legend><div class="inventory-header"><b>Category</b><b>Verified</b><b>Unverified</b><b>Reviewed</b><b>Current / Target</b></div><div v-for="[category, count] in inventoryRows" :key="category" class="inventory-row"><b>{{ category }}</b><span>{{ count.verified }}</span><span>{{ count.unverified }}</span><span>{{ count.reviewed }}</span><span>{{ count.total }} / {{ count.target }}</span></div><div class="inventory-row inventory-total"><b>TOTAL</b><span>{{ inventoryTotals.verified }}</span><span>{{ inventoryTotals.unverified }}</span><span>{{ inventoryTotals.reviewed }}</span><span>{{ inventoryTotals.total }} / {{ inventoryTotals.target }}</span></div><p>Production selects verified content only. Research items remain visible for review.</p></fieldset>
    </section>
    <MackContentReview />
    <p class="note">Runs without a multiplayer room. Dialogue and narration remain text scripts until Mack’s permanent voice is selected and approved assets are generated.</p>
  </main>
</template>

<style scoped>
.studio{max-width:1150px;margin:auto;padding:22px;color:#F5F7F8;background:#181F24;border-radius:22px;font:500 14px/1.45 system-ui,sans-serif}.studio header,.row{display:flex;align-items:center;justify-content:space-between;gap:12px}.studio h1{margin:0;font-size:34px}.eyebrow,.cue{color:#FFB83D;font-size:11px;font-weight:900;letter-spacing:.18em}.stage{position:relative;overflow:hidden;display:grid;justify-items:center;gap:10px;min-height:420px;margin:18px 0;padding:20px;border-radius:18px;background:radial-gradient(ellipse at 50% 25%,#26343B,#101518 75%);text-align:center}.film{position:absolute;inset:0;pointer-events:none;opacity:.18;background:repeating-linear-gradient(0deg,transparent 0 3px,#000 4px 5px)}.stage>*:not(.film){z-index:1}.stage h2{max-width:36ch;margin:0;font-size:clamp(22px,3vw,36px)}.choice-preview{display:grid;grid-template-columns:1fr 1fr;gap:7px;width:min(780px,100%)}.choice-preview span{padding:8px;border-radius:9px;background:#fff2}.choice-preview .answer{outline:2px solid #36C98F}.film-count,.note{color:#A1AEB6}.controls{display:grid;grid-template-columns:1fr 1.5fr;gap:12px}.controls fieldset{min-width:0;padding:14px;border:1px solid #fff3;border-radius:12px}.controls legend{color:#FFB83D;font-weight:900}.controls label{display:inline-flex;flex-direction:column;gap:4px;margin:6px 10px 6px 0}.controls select,.controls button{max-width:100%;padding:8px 10px;border:1px solid #fff3;border-radius:8px;background:#222B32;color:#fff;font:inherit}.controls button{cursor:pointer}.controls button:hover{background:#34434B}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.grid button{text-transform:capitalize}.row select{flex:1}.note{font-size:12px}@media(max-width:750px){.controls{grid-template-columns:1fr}.choice-preview{grid-template-columns:1fr}.studio header{align-items:flex-start;flex-direction:column}}
.pack{display:flex;align-items:center;gap:8px;margin-top:10px;color:#FFB83D}.pack input{max-width:100%;font:inherit;color:#fff}.controls fieldset>p[role=status]{min-height:1.4em;color:#A1AEB6;font-size:12px}.verified{overflow-wrap:anywhere;color:#A1AEB6;font-size:11px}
.stage.television{border:clamp(9px,2vw,22px) solid #202A30;border-radius:34px;box-shadow:inset 0 0 0 3px #aaa2,0 15px 45px #000b;background:radial-gradient(ellipse at 50% 25%,#26343B,#101518 75%);min-height:470px}.stage.television:after{content:'MACK STUDIO · TV PRESENTATION STUDY';position:absolute;bottom:7px;left:50%;translate:-50% 0;color:#fff7;font-size:9px;font-weight:900;letter-spacing:.16em}.logo-sample{max-width:90%;font-size:clamp(38px,8vw,82px);font-weight:1000;line-height:.9;letter-spacing:-.06em;color:#FFB83D;text-shadow:0 5px #702744}.logo-sample.block{padding:10px 22px;border:5px solid #FFB83D;background:#d8325b;color:#fff;letter-spacing:.05em;transform:rotate(-3deg)}.logo-sample.neon{color:#fff;text-shadow:0 0 8px #20D6CD,0 0 24px #20D6CD,0 0 40px #FFB83D;letter-spacing:.12em}.madness-preview{position:relative;z-index:1;display:grid;justify-items:center;gap:8px;padding:14px}.madness-preview .mack-hand{position:absolute;right:-50px;top:-70px;width:150px;opacity:.28;rotate:15deg}.madness-preview p{margin:0;color:#FFB83D;letter-spacing:.18em;font-weight:900}.madness-preview h2{color:#FFB83D}.madness-preview strong{font-size:clamp(28px,5vw,54px)}.madness-preview small{max-width:65ch;overflow-wrap:anywhere;color:#A1AEB6}.madness-preview>div{display:flex;gap:8px}.count-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid #fff2;font-size:12px}.count-row span{white-space:nowrap;color:#A1AEB6}.controls input[type=range]{accent-color:#FFB83D}.studio .opening{width:100%;min-height:330px;border-radius:10px}.studio .opening-loading{min-height:330px}.controls fieldset>label:has(input[type=checkbox]){display:flex;flex-direction:row;align-items:center}.controls fieldset>p{color:#A1AEB6;font-size:12px}
.voice-auditions{grid-column:1/-1}.voice-card{margin-top:12px;padding:10px;border:1px solid #fff2;border-radius:10px}.voice-card-title{display:flex;justify-content:space-between;color:#20D6CD}.voice-card-title span,.voice-sample small,.audit-warning{color:#A1AEB6}.voice-sample{display:grid;gap:4px;margin-top:8px;padding:10px;border-radius:8px;background:#101518}.voice-sample code{overflow-wrap:anywhere;color:#FFB83D;font-size:10px}.voice-sample p{margin:0;color:#F5F7F8}.voice-sample small,.audit-status,.audit-warning{font-size:10px}.identity-results{max-height:240px;overflow:auto;color:#F5F7F8;font-size:11px}
.voice-review-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px}.voice-review-controls label{display:flex!important;align-items:center;flex-direction:row!important;gap:6px!important;margin:0!important;padding:5px 8px;border:1px solid #ffffff20;border-radius:8px;color:#dce5e4;font-size:12px}.voice-review-controls button,.voice-review-controls select,.comparison-grid button{padding:7px 10px!important;border:1px solid #ffffff25!important;border-radius:8px!important;background:#202b30!important;color:#f5f7f8!important}.voice-review-controls button[aria-pressed=true]{border-color:#ffbd49!important;color:#ffcf72!important}.voice-review-controls input{accent-color:#20d6cd}.voice-review-controls select{padding:5px 7px!important}.voice-comparison{margin:12px 0;padding:12px;border:1px solid #20d6cd66;border-radius:12px;background:#102326}.voice-comparison>strong{color:#7ce9e1}.comparison-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px;margin-top:9px}.comparison-grid>div{display:grid;gap:6px;padding:9px;border:1px solid #ffffff20;border-radius:8px;background:#172226}.comparison-grid span{color:#aab8ba;font-size:10px;overflow-wrap:anywhere}.comparison-grid button{cursor:pointer}.voice-card audio{width:min(100%,480px)}
.dialogue-preview{max-width:56ch;margin:2px 0 0;padding:10px 15px;border-left:3px solid #FFB83D;border-radius:3px 9px 9px 3px;background:#0d1316d9;color:#fff;font-size:clamp(14px,2vw,18px);font-style:italic}
.script-preview{max-height:210px;overflow:auto;display:grid;gap:6px;margin:8px 0;padding-left:22px}.script-preview li{padding:7px 9px;border-radius:7px;background:#ffffff0a}.script-preview code,.asset-id code{display:block;color:#20D6CD;font-size:10px;overflow-wrap:anywhere}.script-preview span{display:block;color:#e4e8e9;font-size:12px}.asset-id{padding:8px;border-radius:8px;background:#102326}.inventory{grid-column:1/-1}.inventory-header,.inventory-row{display:grid;grid-template-columns:minmax(170px,1.6fr) repeat(3,minmax(64px,.55fr)) minmax(100px,.9fr);align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid #ffffff17;font-size:11px}.inventory-header{position:sticky;top:0;color:#20D6CD;background:#181F24;font-weight:900}.inventory-row>span{text-align:center;color:#c4ced0}.inventory-total{border:0;border-radius:7px;background:#ffffff10;color:#FFB83D;font-weight:900}.inventory-total>span{color:#FFB83D;font-weight:900}.studio-commercial-sketch{position:relative;z-index:1;display:grid;justify-items:center;gap:6px;max-width:680px;padding:12px;border:2px solid #FFB83D;border-radius:14px;background:linear-gradient(135deg,#30352c,#141a1b);box-shadow:0 12px 26px #0008}.studio-commercial-sketch>span{font-size:54px;filter:drop-shadow(0 6px 5px #0008)}.studio-commercial-sketch>strong{color:#FFB83D;font-size:clamp(16px,2vw,25px)}.studio-commercial-sketch>b{color:#20D6CD}.commercial-beat{display:grid;grid-template-columns:minmax(90px,.8fr) 1.4fr;gap:4px 12px;width:min(580px,95%);padding:7px;border-top:1px solid #ffffff22;text-align:left}.commercial-beat small{color:#c0cbcd}.commercial-beat p{margin:0;color:#fff;font-size:12px}.commercial-beat code{grid-column:1/-1;color:#20D6CD;font-size:9px;overflow-wrap:anywhere}
@media(max-width:700px){.inventory-header,.inventory-row{grid-template-columns:minmax(120px,1fr) repeat(3,46px) minmax(82px,.8fr);gap:4px;padding:6px 3px;font-size:9px}.script-preview{padding-left:16px}.commercial-beat{grid-template-columns:1fr;gap:3px}}
</style>
