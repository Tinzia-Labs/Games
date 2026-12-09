import { VERIFIED_STARTER_BANK, VERIFIED_MACKBACK_BANK } from './questions'

export type Difficulty = 'easy' | 'medium' | 'hard'
export type Question = {
  id: string
  category: string
  difficulty: Difficulty
  intro: string
  prompt: string
  choices: [string, string, string, string]
  correct: number
  explanation: string
  timerSeconds?: number
  language?: string
  title?: string
  answerCommentary?: Partial<Record<0 | 1 | 2 | 3, string>>
  pointValue?: number
  audio?: { intro?: string; question?: string; choices?: string[]; explanation?: string }
  animationCue?: string
  provenance?: Array<{ url: string; note?: string }>
  license?: string
  verificationStatus?: 'unverified' | 'reviewed' | 'verified'
}
export type EpisodeOptions = {
  questionCount: number
  bonusFrequency: 'off' | 'normal' | 'often'
  categories?: string[]
  difficulty?: Difficulty | 'mixed'
  questions?: Question[]
  recentQuestionIds?: string[]
  recentMackBackIds?: string[]
  mackBackQuestions?: Question[]
}
export type Episode = { regular: Question[]; bonuses: Question[]; bonusAfter: number[] }
export type PublicQuestion = Omit<Question, 'correct' | 'explanation'> & { explanation: string | null }

export function publicQuestion(question: Question, reveal = false): PublicQuestion {
  const { correct: _correct, explanation, ...publicPart } = question
  return { ...publicPart, explanation: reveal ? explanation : null }
}

function hashSeed(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return h >>> 0
}

function rng(seed: string): () => number {
  let state = hashSeed(seed) || 1
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j] as T, out[i] as T]
  }
  return out
}

function shuffledQuestion(q: Question, random: () => number): Question {
  const choices = q.choices.map((text, index) => ({ text, correct: index === q.correct }))
  const shuffled = shuffle(choices, random)
  return { ...q, choices: shuffled.map((x) => x.text) as Question['choices'], correct: shuffled.findIndex((x) => x.correct) }
}

export function createEpisode(seed: string, options: EpisodeOptions): Episode {
  const random = rng(seed)
  const sourcePool = options.questions?.length ? options.questions : VERIFIED_STARTER_BANK
  let pool = sourcePool.filter((q) => !options.categories?.length || options.categories.includes(q.category))
  if (options.difficulty && options.difficulty !== 'mixed') pool = pool.filter((q) => q.difficulty === options.difficulty)
  if (!pool.length) pool = [...sourcePool]
  const requestedCount = Math.min(Math.max(1, options.questionCount), pool.length)
  const recent = new Set(options.recentQuestionIds ?? [])
  const freshPool = pool.filter((question) => !recent.has(question.id))
  if (freshPool.length >= requestedCount) pool = freshPool
  const regular = shuffle(pool, random).slice(0, requestedCount).map((q) => shuffledQuestion(q, random))
  if (options.bonusFrequency === 'off') return { regular, bonuses: [], bonusAfter: [] }
  const mackBackBank = options.mackBackQuestions?.length ? options.mackBackQuestions : VERIFIED_MACKBACK_BANK
  const count = Math.min(mackBackBank.length, options.bonusFrequency === 'often' ? 2 : (random() < 0.5 ? 1 : 2))
  const recentBonusIds = new Set(options.recentMackBackIds ?? [])
  const freshBonuses = mackBackBank.filter((question) => !recentBonusIds.has(question.id))
  const bonusPool = freshBonuses.length >= count ? freshBonuses : mackBackBank
  const bonuses = shuffle(bonusPool, random).slice(0, count).map((q) => shuffledQuestion(q, random))
  // Don't interrupt the opening or place the surprise after the final regular question.
  const slots = shuffle(Array.from({ length: Math.max(1, regular.length - 2) }, (_, i) => i + 2), random)
  const bonusAfter = slots.slice(0, Math.min(count, slots.length)).sort((a, b) => a - b)
  return { regular, bonuses, bonusAfter }
}

export function createMadnessOrder(seed: string, size: number): number[] {
  const count = Math.max(0, Math.trunc(size))
  return shuffle(Array.from({ length: count }, (_, index) => index), rng(`${seed}:madness`))
}

export function scoreTriviaAnswer(input: { choice: number | null | undefined; correct: number; elapsedMs: number; timerSeconds: number; basePoints: number }): number {
  if (input.choice == null || !Number.isInteger(input.choice)) return 0
  if (input.choice !== input.correct) return -Math.round(input.basePoints * 0.3)
  if (input.timerSeconds <= 0) return input.basePoints
  const duration = Math.max(1, input.timerSeconds * 1000)
  const elapsed = Math.min(duration, Math.max(0, input.elapsedMs))
  return Math.round(input.basePoints * (1 - elapsed / (duration * 2)))
}

export type AttackState = {
  attacker: string
  target: string
  submitted: Set<string>
  connected: Set<string>
  charges: Map<string, number>
  activeAttack: { attacker: string; target: string } | null
}

export function canAttack(state: AttackState): boolean {
  return state.attacker !== state.target && (state.charges.get(state.attacker) ?? 0) > 0 &&
    state.connected.has(state.attacker) && state.connected.has(state.target) &&
    !state.submitted.has(state.target) && state.activeAttack === null
}

export function parseSmackEventKey(key: string): { turnId: string; attacker: string; target: string } | null {
  const [, turnId, attacker, target] = key.split('/')
  return turnId && attacker && target ? { turnId, attacker, target } : null
}

export function parseMadnessEventKey(key: string): { index: number; playerId: string } | null {
  const [, rawIndex, playerId] = key.split('/')
  const index = Number(rawIndex)
  return Number.isInteger(index) && playerId ? { index, playerId } : null
}

export function resolveAttack(input: { attackerScore: number; victimScore: number; victimCorrect: boolean; amount: number }): { attackerScore: number; victimScore: number } {
  const amount = Math.max(0, Math.trunc(input.amount))
  return input.victimCorrect
    ? { attackerScore: input.attackerScore - amount, victimScore: input.victimScore + amount }
    : { attackerScore: input.attackerScore + amount, victimScore: input.victimScore - amount }
}

export function scoreFinaleAnswer(input: { correct: boolean; streak: number; value: number }): { points: number; streak: number; multiplier: number } {
  if (!input.correct) return { points: -Math.abs(input.value), streak: 0, multiplier: 1 }
  const streak = Math.max(0, Math.trunc(input.streak)) + 1
  const multiplier = streak >= 5 ? 3 : streak >= 3 ? 2 : 1
  return { points: Math.abs(input.value) * multiplier, streak, multiplier }
}

export function boardRows(scores: Map<string, number>, names: Map<string, string>): Array<{ id: string; name: string; score: number }> {
  return [...names].map(([id, name]) => ({ id, name, score: scores.get(id) ?? 0 })).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
}
