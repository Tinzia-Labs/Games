import type { RelayValue } from '@doot-games/engine'
import { injectDootRoom } from '@doot-games/engine/vue'
import type { GameComposition, StandardResults } from '@doot-games/sdk'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createMackAudio } from './audio'
import { canAttack, createEpisode, createMadnessOrder, parseMadnessEventKey, parseSmackEventKey, publicQuestion, resolveAttack, scoreFinaleAnswer, scoreTriviaAnswer } from './logic'
import type { Difficulty, Question } from './logic'
import { MACKBACK_BANK, MACK_MADNESS_BANK, QUESTION_BANK, VERIFIED_MACK_MADNESS_BANK } from './questions'
import { FICTIONAL_COMMERCIALS, RANDOMIZED_CORRECT_REACTIONS, RANDOMIZED_INCORRECT_REACTIONS, pickRandom } from './productionContent'
import { CONTEXTUAL_DIALOGUE, nextContextualDialogue, type GameplaySituation } from './contextualDialogue'
import { pickFresh, pickOpening, readEpisodeMemory, readReplayMemory, rememberEpisode, saveEpisodeMemory, type ReplayMemory } from './replayMemory'
import type { MackShow, ShowQuestion } from './show'

type PublishedReview = {
  questionOverrides: Record<string, Record<string, unknown>>
  disabledQuestions: string[]
  dialogueOverrides: Record<string, string>
  disabledDialogue: string[]
}

export type MackSettings = { questionCount: number; difficulty: Difficulty | 'mixed'; categories?: string[]; bonusFrequency: 'off' | 'normal' | 'often'; timerSeconds: number; charges: number; finaleDuration: 60 | 30 | 90; humor: 'mild' | 'sharp'; narration: boolean; scoring: 'standard' | 'generous' }

export function useSmackShow() {
  const room = injectDootRoom()
  const show = ref<MackShow | null>(null)
  const started = ref(false)
  const muted = ref(false)
  const narrating = ref(false)
  const musicVolume = ref(0.42)
  const narrationVolume = ref(1)
  const effectsVolume = ref(0.7)
  const now = ref(Date.now())
  const questionCount = ref(0)
  const answerCount = ref(0)
  const forceReveal = ref(false)
  const scores = new Map<string, number>()
  const names = new Map<string, string>()
  const charges = new Map<string, number>()
  const answers = new Map<string, { choice: number; at: number }>()
  const finalePicks = new Map<string, number>()
  const streaks = new Map<string, number>()
  const lossStreaks = new Map<string, number>()
  const audio = createMackAudio()
  watch([musicVolume, narrationVolume, effectsVolume], ([music, narration, effects], old) => {
    audio.setVolumes({ music, narration, effects })
    if (music > 0 && old?.[0] === 0 && show.value && show.value.phase !== 'winner') audio.startMusic(show.value.phase === 'finale' ? 'finale' : 'theme')
  }, { immediate: true })
  let timer: ReturnType<typeof setInterval> | null = null
  let answersTick = 0
  let activeQuestion: Question | null = null
  let activeQuestionStartedAt = 0
  let episodeId = ''
  let episodeMemory: ReplayMemory = { questions: [], mackBacks: [], commercials: [], openings: [] }
  let openingMode: 'loading' | 'survey' = 'loading'
  let episodeCommercial = FICTIONAL_COMMERCIALS[0]!
  let usedDialogueIds = new Set<string>()
  let publishedReview: PublishedReview = { questionOverrides: {}, disabledQuestions: [], dialogueOverrides: {}, disabledDialogue: [] }
  let activeMadness = VERIFIED_MACK_MADNESS_BANK
  let activeDialogue = CONTEXTUAL_DIALOGUE
  async function loadPublishedReview() {
    try {
      const response = await fetch('/api/smack-attack/content-review', { cache: 'no-store' })
      if (!response.ok) return
      publishedReview = await response.json() as PublishedReview
      activeMadness = MACK_MADNESS_BANK
        .filter((question) => question.verificationStatus === 'verified' || publishedReview.questionOverrides['madness:' + question.id]?.verificationStatus === 'verified')
        .filter((question) => !publishedReview.disabledQuestions.includes('madness:' + question.id))
        .map((question) => {
          const patch = publishedReview.questionOverrides['madness:' + question.id] ?? {}
          return { ...question, ...patch, answer: typeof patch.answer === 'boolean' ? Number(patch.answer) : Number(patch.answer ?? question.answer) } as typeof question
        })
      activeDialogue = Object.fromEntries(Object.entries(CONTEXTUAL_DIALOGUE).map(([situation, lines]) => [situation,
        lines.filter((line) => !publishedReview.disabledDialogue.includes(line.id)).map((line) => ({ ...line, text: publishedReview.dialogueOverrides[line.id] ?? line.text })),
      ])) as typeof CONTEXTUAL_DIALOGUE
    } catch { /* The committed verified bank remains playable if review data is unavailable. */ }
  }
  function applyReviewQuestion(question: Question): Question {
    const kind = MACKBACK_BANK.some((item) => item.id === question.id) ? 'mackback' : 'classic'
    const key = kind + ':' + question.id
    if (publishedReview.disabledQuestions.includes(key)) return question
    return { ...question, ...(publishedReview.questionOverrides[key] as Partial<Question> | undefined) }
  }
  function replayScope() { return `game-night:${room.code.value || 'unassigned'}` }
  function restoreDialogueHistory() {
    try { usedDialogueIds = new Set(JSON.parse(sessionStorage.getItem(`mack-dialogue-used:${replayScope()}:${episodeId}`) ?? '[]') as string[]) } catch { usedDialogueIds = new Set() }
  }
  function selectDialogue(situation: GameplaySituation) {
    const selected = nextContextualDialogue(situation, usedDialogueIds, activeDialogue)
    try { sessionStorage.setItem(`mack-dialogue-used:${replayScope()}:${episodeId}`, JSON.stringify([...usedDialogueIds])) } catch { /* The current episode still avoids repeats in memory. */ }
    return selected
  }
  function chooseEpisodeMemory(questionIds: string[], mackBackIds: string[]) {
    const scope = replayScope()
    episodeMemory = rememberEpisode(scope, episodeMemory, { questions: questionIds, mackBacks: mackBackIds, opening: openingMode })
  }
  let madnessOrder: number[] = []
  const episodeStorageKey = () => `mack-episode-seed:${room.code.value || 'unassigned'}`
  function readEpisodeId() {
    try { return sessionStorage.getItem(episodeStorageKey()) ?? '' } catch { return '' }
  }
  function saveEpisodeId(value: string) {
    try { sessionStorage.setItem(episodeStorageKey(), value) } catch { /* An in-memory seed still supports this round. */ }
  }
  let recoveryTimer: ReturnType<typeof setInterval> | null = null
  let settings: MackSettings = { questionCount: 10, difficulty: 'mixed', bonusFrequency: 'normal', timerSeconds: 20, charges: 1, finaleDuration: 60, humor: 'mild', narration: true, scoring: 'standard' }

  const current = computed(() => show.value)
  const remaining = computed(() => {
    now.value
    const activeAttack = show.value?.attack && !show.value.attack.resolved ? show.value.attack.deadline : null
    const deadline = activeAttack ?? show.value?.question?.deadline ?? show.value?.finale?.deadline
    return deadline ? Math.max(0, Math.ceil((deadline - now.value) / 1000)) : null
  })
  const standings = computed(() => { void answersTick; return [...names].map(([id, name]) => ({ id, name, score: scores.get(id) ?? 0 })).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)) })

  function publish(next: MackShow) {
    answersTick++
    next.scores = [...names].map(([id, name]) => ({ id, name, score: scores.get(id) ?? 0 })).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    next.charges = Object.fromEntries(charges)
    next.settings = { ...settings, categories: settings.categories ? [...settings.categories] : [] }
    show.value = next
    room.publishExtra('show', next as unknown as RelayValue)
  }
  async function say(_line: string, asset?: string) {
    if (!settings.narration || narrationVolume.value <= 0 || muted.value) return
    narrating.value = true
    if (asset) await audio.playVoiceAsset(asset)
    narrating.value = false
  }
  async function sayQuestion(q: Question, opening: string) {
    if (q.audio?.intro && q.audio?.question) {
      await say(opening, q.audio.intro)
      await say(q.prompt, q.audio.question)
    } else await say(`${opening} ${q.prompt}`)
  }
  const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

  function updateBoard() {
    answersTick++
    if (!show.value) return
    const rows = [...names].map(([id, name]) => ({ id, name, score: scores.get(id) ?? 0 })).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    publish({ ...show.value, scores: rows, charges: Object.fromEntries(charges) })
  }
  function initCast() {
    streaks.clear()
    lossStreaks.clear()
    for (const player of room.players.value) {
      names.set(player.id, player.name)
      scores.set(player.id, 0)
      charges.set(player.id, settings.charges)
    }
    answersTick++
  }
  function baseShow(phase: MackShow['phase'], hostState: MackShow['hostState'], caption: string): MackShow {
    return { phase, hostState, caption, scores: standings.value, charges: Object.fromEntries(charges) }
  }
  function answerCountInShow(extra: Partial<MackShow> = {}) {
    if (!show.value) return
    publish({ ...show.value, locked: [...answers.keys()], ...extra })
  }
  function qPayload(q: Question, turnId: string, i: number, regularIndex: number, total: number, points: number, deadline: number, bonus: boolean): ShowQuestion {
    return { ...publicQuestion(q), turnId, index: i, regularIndex, total, points, deadline, bonus }
  }
  function acceptedRoster(): Set<string> {
    return new Set(room.players.value.map((p) => p.id))
  }

  function makeEpisode(memory: ReplayMemory = episodeMemory) {
    const composition = room.config.value as unknown as GameComposition | null
    const rawQuestions = (composition?.rounds[0]?.content as { questions?: unknown[] } | undefined)?.questions ?? []
    const configuredQuestions = rawQuestions.flatMap((raw, i): Question[] => {
      if (!raw || typeof raw !== 'object') return []
      const row = raw as Record<string, unknown>
      const rawChoices = Array.isArray(row.choices) ? row.choices : Array.isArray(row.a) ? row.a : typeof row.options === 'string' ? row.options.split('|') : []
      const choices = rawChoices.map(String).map((x) => x.trim()).filter(Boolean)
      const rawCorrect = row.correct ?? row.c
      const correct = Number(rawCorrect)
      if (typeof row.prompt !== 'string' && typeof row.question !== 'string' && typeof row.q !== 'string') return []
      if (choices.length !== 4 || !Number.isInteger(correct) || correct < 0 || correct > 3) return []
      const diff = String(row.difficulty)
      const prompt = String(row.prompt ?? row.question ?? row.q)
      const category = String(row.category ?? row.cat ?? 'CREATOR DECK')
      const source = QUESTION_BANK.find((q) => q.prompt === prompt && q.category === category && q.choices.join('\u0000') === choices.join('\u0000') && q.correct === correct)
      return [{
        id: String(row.id ?? source?.id ?? `configured-${i + 1}`), category,
        difficulty: (diff === 'easy' || diff === 'hard' ? diff : 'medium') as Difficulty,
        intro: String(row.intro ?? 'Mack borrowed this one from a creator deck. He promises to return it.'),
        prompt, choices: choices as Question['choices'], correct,
        explanation: String(row.explanation ?? 'The attached question deck supplied the answer.'),
        title: String(row.title ?? source?.title ?? prompt), language: String(row.language ?? source?.language ?? 'en'),
        pointValue: Number(row.pointValue ?? source?.pointValue ?? 1000), audio: (row.audio as Question['audio']) ?? source?.audio,
        animationCue: String(row.animationCue ?? source?.animationCue ?? 'question-number'),
        provenance: Array.isArray(row.provenance) ? row.provenance as Question['provenance'] : source?.provenance,
        license: String(row.license ?? source?.license ?? 'User-provided content; rights must be confirmed by pack author'),
        verificationStatus: source?.verificationStatus ?? 'unverified',
        answerCommentary: (row.answerCommentary as Question['answerCommentary']) ?? source?.answerCommentary,
      }]
    })
    const sourceBackedConfig = configuredQuestions.length > 0 && configuredQuestions.every((question) => QUESTION_BANK.some((source) => source.id === question.id || (source.prompt === question.prompt && source.category === question.category)))
    const questionPool = sourceBackedConfig
      ? QUESTION_BANK.filter((question) => question.verificationStatus === 'verified' || publishedReview.questionOverrides['classic:' + question.id]?.verificationStatus === 'verified')
      : configuredQuestions
    const mackBackPool = MACKBACK_BANK
      .filter((question) => question.verificationStatus === 'verified' || publishedReview.questionOverrides['mackback:' + question.id]?.verificationStatus === 'verified')
      .filter((question) => !publishedReview.disabledQuestions.includes('mackback:' + question.id))
      .map(applyReviewQuestion)
    return createEpisode(episodeId || room.code.value || 'mack', {
      questionCount: settings.questionCount, bonusFrequency: settings.bonusFrequency, difficulty: settings.difficulty,
      categories: settings.categories, questions: questionPool.map(applyReviewQuestion).filter((question) => !publishedReview.disabledQuestions.includes((MACKBACK_BANK.some((item) => item.id === question.id) ? 'mackback:' : 'classic:') + question.id)),
      mackBackQuestions: mackBackPool,
      recentQuestionIds: memory.questions, recentMackBackIds: memory.mackBacks,
    })
  }

  async function playRegular(episode: ReturnType<typeof createEpisode>, startAt = 0, bonusStart = 0) {
    let bonusIndex = bonusStart
    for (let i = startAt; i < episode.regular.length; i++) {
      const q = episode.regular[i]!
      const doubled = i >= 5
      const base = (doubled ? 2000 : 1000) * (settings.scoring === 'generous' ? 1.5 : 1)
      await askQuestion(q, `r-${i}`, i + 1, i, episode.regular.length, base, settings.timerSeconds, false)
      if (episode.bonusAfter.includes(i + 1)) {
        const bonus = episode.bonuses[bonusIndex]
        if (bonus) await askQuestion(bonus, `b-${bonusIndex + 1}`, bonusIndex + 1, i, episode.bonuses.length, 1500 * (settings.scoring === 'generous' ? 1.5 : 1), Math.min(15, settings.timerSeconds), true)
        bonusIndex++
      }
      if (i === 4 && episode.regular.length >= 6) await takeBreak()
    }
    await runFinale()
  }

  async function resumeEpisode() {
    const state = show.value
    if (started.value || !room.isHost.value || !state?.settings || room.phase.value === 'lobby' || room.phase.value === 'results') return
    started.value = true
    settings = { ...settings, ...state.settings, categories: state.settings.categories ?? [] } as MackSettings
    episodeId = readEpisodeId() || room.code.value || 'mack'
    episodeMemory = readEpisodeMemory(replayScope(), episodeId) ?? readReplayMemory(replayScope())
    openingMode = state.openingMode ?? pickOpening(episodeMemory.openings)
    restoreDialogueHistory()
    await loadPublishedReview()
    madnessOrder = createMadnessOrder(episodeId, activeMadness.length)
    for (const row of state.scores) { names.set(row.id, row.name); scores.set(row.id, row.score) }
    for (const player of room.players.value) { names.set(player.id, player.name); if (!scores.has(player.id)) scores.set(player.id, 0) }
    for (const [id, count] of Object.entries(state.charges)) charges.set(id, count)
    for (const player of room.players.value) if (!charges.has(player.id)) charges.set(player.id, settings.charges)
    answersTick++
    const episode = makeEpisode(episodeMemory)
    questionCount.value = episode.regular.length
    episodeBonusCount = episode.bonuses.length
    if (state.phase === 'winner') { finishResults(state.winner); return }
    if (state.phase === 'finale') { await runFinale(); return }
    if (state.phase === 'opening') { await delay(7000); await playRegular(episode); return }
    if (state.phase === 'commercial') {
      await delay(500)
      await playRegular(episode, 5, episode.bonusAfter.filter((n) => n <= 5).length)
      return
    }
    const currentQuestion = state.question
    if (!currentQuestion) { await playRegular(episode); return }
    const i = currentQuestion.regularIndex
    let bonusIndex = episode.bonusAfter.filter((n) => n <= i).length
    const active = state.phase === 'question' || state.phase === 'mackback'
    if (currentQuestion.bonus) {
      const b = currentQuestion.index - 1
      if (active) {
        const q = episode.bonuses[b]
        if (q) await askQuestion(q, currentQuestion.turnId, currentQuestion.index, i, episode.bonuses.length, currentQuestion.points, settings.timerSeconds > 0 ? settings.timerSeconds : 0, true, state.attack && !state.attack.resolved ? state.attack : undefined)
      }
      bonusIndex = Math.max(bonusIndex, b + 1)
    } else {
      if (active) {
        const q = episode.regular[i]
        if (q) await askQuestion(q, currentQuestion.turnId, i + 1, i, episode.regular.length, currentQuestion.points, settings.timerSeconds, false, state.attack && !state.attack.resolved ? state.attack : undefined)
      }
      if (episode.bonusAfter.includes(i + 1)) {
        const q = episode.bonuses[bonusIndex]
        if (q) await askQuestion(q, `b-${bonusIndex + 1}`, bonusIndex + 1, i, episode.bonuses.length, 1500 * (settings.scoring === 'generous' ? 1.5 : 1), Math.min(15, settings.timerSeconds), true)
        bonusIndex++
      }
    }
    await playRegular(episode, i + 1, bonusIndex)
  }

  async function askQuestion(q: Question, turnId: string, index: number, regularIndex: number, total: number, points: number, seconds: number, bonus: boolean, pendingAttack?: MackShow['attack']) {
    activeQuestion = q
    answers.clear()
    answerCount.value = 0
    activeQuestionStartedAt = Date.now()
    forceReveal.value = false
    const deadline = seconds > 0 ? activeQuestionStartedAt + seconds * 1000 : 0
    const hostState = bonus ? 'retro' : 'classic'
    const cue = bonus ? 'rewind' : 'transition'
    audio.play(cue)
    const question = qPayload(q, turnId, index, regularIndex, total, points, deadline, bonus)
    const intro = settings.humor === 'sharp' ? q.intro : 'Mack has a fact. It was in a book, which he used to prop open a door.'
    publish({ ...baseShow(bonus ? 'mackback' : 'question', hostState, intro), question, attack: pendingAttack ? { ...pendingAttack, deadline: Date.now() + 5000, resolved: false } : undefined })
    void sayQuestion(q, intro)
    while (true) {
      const attackPending = !!show.value?.attack && !show.value.attack.resolved
      if (!attackPending && (forceReveal.value || (seconds > 0 && Date.now() >= deadline))) break
      const everyoneAnswered = acceptedRoster().size > 0 && [...acceptedRoster()].every((pid) => answers.has(pid))
      if (everyoneAnswered && !attackPending && !forceReveal.value) break
      await delay(100)
    }
    const roster = room.players.value.map((player) => player.id)
    const priorRows = [...names].map(([id, name]) => ({ id, name, score: scores.get(id) ?? 0 })).sort((a, b) => b.score - a.score)
    const priorLeaderScore = priorRows[0]?.score ?? 0
    const results: Array<{ id: string; choice: number | null; pts: number }> = []
    for (const [id, response] of answers) {
      const pts = scoreTriviaAnswer({ choice: response.choice, correct: q.correct, elapsedMs: response.at - activeQuestionStartedAt, timerSeconds: seconds || Math.max(1, Math.ceil((response.at - activeQuestionStartedAt) / 1000)), basePoints: points })
      scores.set(id, (scores.get(id) ?? 0) + pts)
      results.push({ id, choice: response.choice, pts })
    }
    const rightCount = results.filter((r) => r.choice === q.correct).length
    for (const pid of roster) {
      if (answers.get(pid)?.choice === q.correct) {
        streaks.set(pid, (streaks.get(pid) ?? 0) + 1)
        lossStreaks.set(pid, 0)
      } else {
        streaks.set(pid, 0)
        lossStreaks.set(pid, (lossStreaks.get(pid) ?? 0) + 1)
      }
    }
    const timedOutCount = roster.filter((pid) => !answers.has(pid)).length
    const liveRows = [...names].map(([id, name]) => ({ id, name, score: scores.get(id) ?? 0 })).sort((a, b) => b.score - a.score)
    const liveTopScore = liveRows[0]?.score ?? 0
    const newLeaders = liveRows.filter((row) => row.score === liveTopScore)
    const oldLeaders = priorRows.filter((row) => row.score === priorLeaderScore).map((row) => row.id)
    const situations: GameplaySituation[] = []
    if (timedOutCount) situations.push('timeout')
    if (roster.length && rightCount === roster.length) situations.push('all-correct')
    else if (roster.length && rightCount === 0 && timedOutCount === 0) situations.push('all-incorrect')
    else if (rightCount === 1 && roster.length > 1) situations.push('only-one-correct')
    if ([...streaks.values()].some((streak) => streak >= 3)) situations.push('winning-streak')
    if ([...lossStreaks.values()].some((streak) => streak >= 3)) situations.push('losing-streak')
    const becameLeader = newLeaders.length === 1 && !oldLeaders.includes(newLeaders[0]!.id)
    if (becameLeader) {
      situations.push('lead-change')
      if ((scores.get(newLeaders[0]!.id) ?? 0) > priorLeaderScore) situations.push('comeback')
    }
    if (liveRows.length > 1 && liveRows[0]!.score === liveRows[1]!.score) situations.push('tie')
    const dialogue = situations.slice(0, 2).map((situation) => selectDialogue(situation))
    const fallbackLine = rightCount
      ? pickRandom(RANDOMIZED_CORRECT_REACTIONS)
      : pickRandom(RANDOMIZED_INCORRECT_REACTIONS)
    const resultLine = dialogue.length
      ? dialogue.map((item) => item.text).join(' ')
      : `${rightCount ? `${rightCount} players got it right.` : 'Nobody got it.'} ${fallbackLine}`
    audio.play(rightCount ? 'correct' : 'incorrect')
    publish({ ...baseShow('reveal', hostState, resultLine), question: { ...question, deadline: Date.now() }, answer: q.correct, explanation: q.explanation, resultLine, dialogue, locked: results.map((r) => r.id) })
    void say(q.explanation, q.audio?.explanation)
    updateBoard()
    await delay(bonus ? 3400 : 2800)
  }

  async function takeBreak() {
    audio.play('transition')
    const ad = episodeCommercial
    audio.play(ad.jingle)
    for (const [index, beat] of ad.beats.entries()) {
      publish({
        ...baseShow('commercial', 'classic', beat.line),
        commercial: { brand: ad.brand, tagline: ad.tagline, copy: ad.copy, visual: ad.visual, scene: beat.scene, beat: index, assetId: `mack.ad.${ad.id}.beat-${String(index + 1).padStart(2, '0')}`, jingle: ad.jingle },
      })
      await delay(1800)
    }
    publish({ ...baseShow('commercial', 'classic', 'The scoreboard is back. Please return to your seats and your previous confidence level.') })
    await delay(1600)
  }

  async function finalPrompt(index: number, start: number, deadline: number) {
    finalePicks.clear()
    const sourceIndex = madnessOrder[index % Math.max(1, madnessOrder.length)] ?? index % Math.max(1, activeMadness.length)
    const source = activeMadness[sourceIndex] ?? VERIFIED_MACK_MADNESS_BANK[0]!
    const interval = Math.floor((Date.now() - start) / 15_000)
    const labels = interval % 2 === 0 ? [source.trueLabel, source.falseLabel] : [source.falseLabel, source.trueLabel]
    const correct = interval % 2 === 0 ? source.answer : 1 - source.answer
    const final = Date.now() >= deadline - 5200
    const value = final ? 2000 : 100 + interval * 100
    const finale = { index, duration: settings.finaleDuration, deadline: Date.now() + (final ? Math.min(5000, deadline - Date.now()) : 2200), rule: `Choose the side that describes it. Rule ${interval + 1}: ${labels[0]} or ${labels[1]}.`, item: source.item, left: labels[0]!, right: labels[1]!, value, final, reveal: false, answers: 0, choices: {} as Record<string, number> }
    audio.play(final ? 'countdown' : 'transition')
    publish({ ...baseShow('finale', 'finale', final ? 'Final challenge. This one is worth 2,000 points.' : finale.rule), finale })
    await delay(final ? Math.max(1200, Math.min(5000, deadline - Date.now())) : 2200)
    const end = finale.deadline
    for (const [pid, choice] of finalePicks) {
      const scored = scoreFinaleAnswer({ correct: choice === correct, streak: streaks.get(pid) ?? 0, value })
      streaks.set(pid, scored.streak)
      scores.set(pid, (scores.get(pid) ?? 0) + scored.points)
      finale.choices[pid] = choice
    }
    audio.play('transition')
    publish({ ...baseShow('finale', 'finale', final ? 'The last call is in. Let’s see who kept their nerve.' : `${source.item}: ${correct === 0 ? labels[0] : labels[1]}. ${value} base points, with streak bonuses.`), finale: { ...finale, deadline: end, correct, reveal: true, answers: finalePicks.size, choices: { ...finale.choices } } })
    updateBoard()
    await delay(final ? 900 : 450)
  }

  async function runFinale() {
    audio.play('finale')
    audio.startMusic('finale')
    publish({ ...baseShow('finale', 'finale', 'RETURN OF THE…') })
    await delay(1100)
    publish({ ...baseShow('finale', 'finale', 'Mack enters the arena. The glasses are legally too shiny.') })
    say('Return of the Mack! It is Mack Madness! Sixty seconds. Two buttons. One extremely confident host.')
    await delay(900)
    const start = Date.now()
    const deadline = start + settings.finaleDuration * 1000
    let i = 0
    while (Date.now() < deadline) {
      await finalPrompt(i++, start, deadline)
      if (Date.now() >= deadline - 800) break
    }
    const winner = standings.value[0]
    const runnerUp = standings.value[1]
    const tied = !!winner && !!runnerUp && winner.score === runnerUp.score
    const scoreGap = winner && runnerUp ? winner.score - runnerUp.score : Number.POSITIVE_INFINITY
    const closingDialogue = tied ? selectDialogue('tie') : scoreGap <= 500 ? selectDialogue('close-finish') : undefined
    audio.play('winner')
    audio.stopMusic()
    const result: MackShow = {
      ...baseShow('winner', 'finale', winner ? `${winner.name} wins! Mack is graciously requesting a recount.${closingDialogue ? ` ${closingDialogue.text}` : ''}` : 'Everybody wins, technically, which is Mack’s least favorite result.'),
      winner: winner ? { ...winner } : undefined,
      dialogue: closingDialogue ? [closingDialogue] : undefined,
    }
    publish(result)
    say(result.caption)
    await delay(5000)
    finishResults(winner)
  }

  function finishResults(winner = standings.value[0]) {
    audio.stopMusic()
    const summary: StandardResults = {
      headline: winner ? `${winner.name} took down Trivia Takedown!` : 'Mack ran out of questions',
      leaderboard: standings.value.map((row) => ({ id: row.id, name: row.name, score: row.score })),
      stats: [{ label: 'Regular questions', value: questionCount.value }, { label: 'MackBacks', value: episodeBonusCount }],
    }
    room.host.finish(summary as unknown as RelayValue)
  }

  let episodeBonusCount = 0
  async function startGame(options?: Partial<MackSettings>) {
    if (started.value || !room.isHost.value || room.phase.value !== 'lobby' || room.players.value.length < 2) return
    settings = { ...settings, ...options }
    episodeId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
    saveEpisodeId(episodeId)
    episodeMemory = readReplayMemory(replayScope())
    saveEpisodeMemory(replayScope(), episodeId, episodeMemory)
    openingMode = pickOpening(episodeMemory.openings)
    episodeCommercial = pickFresh(FICTIONAL_COMMERCIALS, episodeMemory.commercials)
    usedDialogueIds = new Set()
    try { sessionStorage.removeItem(`mack-dialogue-used:${replayScope()}:${episodeId}`) } catch { /* Fresh episodes start with an empty in-memory dialogue history. */ }
    await loadPublishedReview()
    madnessOrder = createMadnessOrder(episodeId, activeMadness.length)
    started.value = true
    audio.wake()
    audio.setMuted(muted.value)
    audio.play('theme')
    audio.startMusic('theme')
    initCast()
    const episode = makeEpisode()
    chooseEpisodeMemory(episode.regular.map((question) => question.id), episode.bonuses.map((question) => question.id))
    episodeMemory = rememberEpisode(replayScope(), episodeMemory, { commercials: [episodeCommercial.id] })
    episodeBonusCount = episode.bonuses.length
    questionCount.value = episode.regular.length
    room.host.start()
    publish({ ...baseShow('opening', 'classic', 'Ladies, gentlemen, and people who clicked the wrong Wi‑Fi network: welcome to Trivia Takedown!'), openingMode })
    await delay(7000)
    await playRegular(episode)
  }

  function connectChannels() {
    room.onExtra('show', (value) => {
      show.value = (value as MackShow | null) ?? null
      if (show.value?.settings) {
        for (const row of show.value.scores) { names.set(row.id, row.name); if (!started.value) scores.set(row.id, row.score) }
        if (!started.value) for (const [id, count] of Object.entries(show.value.charges)) charges.set(id, count)
      }
    })
    room.onExtra('ans/*/*', (value, key) => {
      const [, turnId, pid] = key.split('/')
      const state = show.value
      if (!state?.question || !pid || turnId !== state.question.turnId || answers.has(pid)) return
      if (state.phase !== 'question' && state.phase !== 'mackback') return
      const choice = (value as { choice?: number } | null)?.choice
      if (!Number.isInteger(choice) || (choice as number) < 0 || (choice as number) > 3) return
      if (state.attack && !state.attack.resolved && state.attack.target !== pid) return
      if (!acceptedRoster().has(pid)) return
      answers.set(pid, { choice: choice as number, at: Date.now() })
      answerCount.value = answers.size
      if (state.attack && state.attack.target === pid) {
        state.attack.saved = true
        state.attack.resolved = true
        const att = state.attack.attacker
        const victim = state.attack.target
        const previousRows = [...names].map(([id, name]) => ({ id, name, score: scores.get(id) ?? 0 })).sort((a, b) => b.score - a.score)
        const correct = choice === activeQuestion?.correct
        const moved = resolveAttack({ attackerScore: scores.get(att) ?? 0, victimScore: scores.get(victim) ?? 0, victimCorrect: correct, amount: 2000 })
        scores.set(att, moved.attackerScore)
        scores.set(victim, moved.victimScore)
        audio.play('smack')
        const transferLine = correct ? `${names.get(victim) ?? 'The target'} saved it! Two thousand points go back to them.` : `S’MACK! ${names.get(att) ?? 'The attacker'} takes two thousand points.`
        const newRows = [...names].map(([id, name]) => ({ id, name, score: scores.get(id) ?? 0 })).sort((a, b) => b.score - a.score)
        const previousLeaders = previousRows.filter((row) => row.score === previousRows[0]?.score).map((row) => row.id)
        const newLeaders = newRows.filter((row) => row.score === newRows[0]?.score)
        const dialogue = [selectDialogue(correct ? 'successful-sabotage' : 'failed-sabotage')]
        if (newLeaders.length === 1 && !previousLeaders.includes(newLeaders[0]!.id)) dialogue.push(selectDialogue('lead-change'))
        publish({ ...state, attack: { ...state.attack }, caption: `${transferLine} ${dialogue.map((item) => item.text).join(' ')}`, dialogue })
        say(transferLine)
      }
      answerCountInShow({ locked: [...answers.keys()] })
    })
    room.onExtra('smack/*/*/*', (_value, key) => {
      const state = show.value
      const event = parseSmackEventKey(key)
      const { turnId, attacker, target } = event ?? { turnId: '', attacker: '', target: '' }
      if (!state?.question || state.question.bonus || state.phase !== 'question' || !attacker || !target || turnId !== state.question.turnId) return
      const gate = { attacker, target, submitted: new Set(answers.keys()), connected: acceptedRoster(), charges, activeAttack: state.attack && !state.attack.resolved ? state.attack : null }
      if (!canAttack(gate)) return
      const attackerName = names.get(attacker) ?? room.players.value.find((p) => p.id === attacker)?.name ?? 'Player'
      const targetName = names.get(target) ?? room.players.value.find((p) => p.id === target)?.name ?? 'Player'
      charges.set(attacker, Math.max(0, (charges.get(attacker) ?? 1) - 1))
      audio.play('smack')
      const attack = { attacker, attackerName, target, targetName, deadline: Date.now() + 5000 }
      publish({ ...state, attack, charges: Object.fromEntries(charges), locked: [...answers.keys()], caption: `${attackerName} lays the S’Mack on ${targetName}! Five seconds. Answer for your life.` })
      say(`${attackerName} lays the S’Mack on ${targetName}!`)
      void delay(5000).then(() => {
        const live = show.value
        if (!live?.attack || live.attack.attacker !== attacker || live.attack.resolved) return
        const choice = answers.get(target)?.choice
        const previousRows = [...names].map(([id, name]) => ({ id, name, score: scores.get(id) ?? 0 })).sort((a, b) => b.score - a.score)
        const correct = choice === activeQuestion?.correct
        const moved = resolveAttack({ attackerScore: scores.get(attacker) ?? 0, victimScore: scores.get(target) ?? 0, victimCorrect: correct, amount: 2000 })
        scores.set(attacker, moved.attackerScore)
        scores.set(target, moved.victimScore)
        live.attack.resolved = true
        live.attack.saved = correct
        const line = correct ? `${targetName} survives the S’Mack! Two thousand points change hands.` : `${targetName} missed it. ${attackerName} just took two thousand points.`
        const newRows = [...names].map(([id, name]) => ({ id, name, score: scores.get(id) ?? 0 })).sort((a, b) => b.score - a.score)
        const previousLeaders = previousRows.filter((row) => row.score === previousRows[0]?.score).map((row) => row.id)
        const newLeaders = newRows.filter((row) => row.score === newRows[0]?.score)
        const dialogue = [selectDialogue(correct ? 'successful-sabotage' : 'failed-sabotage')]
        if (newLeaders.length === 1 && !previousLeaders.includes(newLeaders[0]!.id)) dialogue.push(selectDialogue('lead-change'))
        publish({ ...live, caption: `${line} ${dialogue.map((item) => item.text).join(' ')}`, dialogue, attack: { ...live.attack } })
        say(line)
        updateBoard()
      })
    })
    room.onExtra('madness/*/*', (value, key) => {
      const event = parseMadnessEventKey(key)
      const idx = event?.index
      const pid = event?.playerId
      const state = show.value
      if (!state?.finale || idx !== state.finale.index || !pid || finalePicks.has(pid)) return
      const choice = (value as { choice?: number } | null)?.choice
      if (choice !== 0 && choice !== 1) return
      if (!acceptedRoster().has(pid)) return
      finalePicks.set(pid, choice)
      answerCount.value = finalePicks.size
      answerCountInShow({ finale: { ...state.finale, answers: finalePicks.size } })
    })
  }

  onMounted(() => {
    timer = setInterval(() => { now.value = Date.now() }, 200)
    connectChannels()
    recoveryTimer = setInterval(() => { void resumeEpisode() }, 500)
  })
  onBeforeUnmount(() => {
    if (timer) clearInterval(timer)
    if (recoveryTimer) clearInterval(recoveryTimer)
    audio.stop()
  })
  function toggleMute() {
    muted.value = !muted.value
    audio.setMuted(muted.value)
    if (muted.value) { audio.stopMusic(); narrating.value = false }
    else if (show.value?.phase === 'finale') audio.startMusic('finale')
    else if (show.value && show.value.phase !== 'winner') audio.startMusic('theme')
  }

    return { room, show: current, remaining, standings, answerCount, forceReveal, startGame, toggleMute, muted, musicVolume, narrationVolume, effectsVolume, narrating }
}
