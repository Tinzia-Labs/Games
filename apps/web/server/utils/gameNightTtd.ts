import { createEpisode, scoreTriviaAnswer, type Question } from '../../../../packages/games/src/games/smack-attack/logic'
import { VERIFIED_MACK_MADNESS_BANK, type MackMadnessChallenge } from '../../../../packages/games/src/games/smack-attack/questions'

export type TtdCard = { kind: 'classic' | 'mackback'; question: Question } | { kind: 'madness'; challenge: MackMadnessChallenge }
export type TtdAnswer = { choice: number; answeredAt: number }
export type TtdReviewAnswer = { choice: number; correct: boolean; points: number }
export type TtdReviewRound = {
  round: number
  kind: TtdCard['kind']
  category: string
  prompt: string
  choices: string[]
  correct: number
  explanation: string
  item?: string
  answers: Record<string, TtdReviewAnswer>
}
export interface TtdGame {
  version: 1
  participants: string[]
  cards: TtdCard[]
  cursor: number
  phase: 'opening' | 'question' | 'reveal' | 'finished'
  startedAt: number
  deadline: number
  pausedRemainingMs?: number
  answers: Record<string, TtdAnswer>
  smacked: string[]
  effect: { id: string; playerId: string; targetId: string } | null
  revealDeltas: Record<string, number>
  review: TtdReviewRound[]
}
export type TtdPublicState = {
  mode: 'trivia-takedown'
  phase: TtdGame['phase']
  index: number
  total: number
  deadline: number
  kind?: TtdCard['kind']
  category?: string
  prompt?: string
  choices?: string[]
  item?: string
  correct?: number
  explanation?: string
  answeredCount?: number
  submitted?: boolean
  eligible?: boolean
  answers?: Record<string, { choice: number; correct: boolean; points: number }>
  review?: TtdReviewRound[]
  smacked?: string[]
  effect?: TtdGame['effect']
}

const CLASSIC_SECONDS = 20
const MADNESS_SECONDS = 8
const OPENING_MS = 4_500
const REVEAL_MS = 5_000

function seedHash(value: string) {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619)
  return hash >>> 0
}

export function createTtdGame(seed: string, playerIds: string[], now = Date.now()): TtdGame {
  const episode = createEpisode(seed, { questionCount: 10, bonusFrequency: 'normal' })
  const cards: TtdCard[] = []
  for (let i = 0; i < episode.regular.length; i++) {
    cards.push({ kind: 'classic', question: episode.regular[i]! })
    if (episode.bonusAfter.includes(i + 1) && episode.bonuses.length) {
      const bonus = episode.bonuses.shift()
      if (bonus) cards.push({ kind: 'mackback', question: bonus })
    }
  }
  for (let i = 0; i < episode.bonuses.length; i++) cards.push({ kind: 'mackback', question: episode.bonuses[i]! })
  const madness = VERIFIED_MACK_MADNESS_BANK
  const offset = madness.length ? seedHash(`${seed}:madness`) % madness.length : 0
  for (let i = 0; i < Math.min(5, madness.length); i++) {
    const source = madness[(offset + i) % madness.length]!
    const swap = seedHash(`${seed}:${source.id}:choice`) % 2 === 1
    cards.push({ kind: 'madness', challenge: swap ? { ...source, trueLabel: source.falseLabel, falseLabel: source.trueLabel, answer: source.answer === 0 ? 1 : 0 } : source })
  }
  return {
    version: 1,
    participants: [...playerIds],
    cards,
    cursor: 0,
    phase: 'opening',
    startedAt: now + OPENING_MS,
    deadline: now + OPENING_MS,
    answers: {},
    smacked: [],
    effect: null,
    revealDeltas: {},
    review: [],
  }
}

function choiceCount(card: TtdCard) { return card.kind === 'madness' ? 2 : 4 }
function correctChoice(card: TtdCard) { return card.kind === 'madness' ? card.challenge.answer : card.question.correct }
function explain(card: TtdCard) { return card.kind === 'madness' ? `${card.challenge.item} is classified as ${[card.challenge.trueLabel, card.challenge.falseLabel][card.challenge.answer]}.` : card.question.explanation }
function answerDelta(card: TtdCard, answer: TtdAnswer, startedAt: number) {
  if (card.kind === 'madness') return answer.choice === card.challenge.answer ? 600 : -150
  return scoreTriviaAnswer({
    choice: answer.choice,
    correct: card.question.correct,
    elapsedMs: answer.answeredAt - startedAt,
    timerSeconds: card.kind === 'mackback' ? 15 : CLASSIC_SECONDS,
    basePoints: card.kind === 'mackback' ? 1_500 : card.question.pointValue ?? 1_000,
  })
}

export function reduceTtdAnswer(game: TtdGame, playerId: string, choice: number, playerIds: string[], scores: Record<string, number>, now = Date.now()) {
  if (game.phase !== 'question' || now > game.deadline || !playerIds.includes(playerId) || game.answers[playerId]) return { ok: false as const, game, deltas: {} as Record<string, number> }
  const card = game.cards[game.cursor]
  if (!card || !Number.isInteger(choice) || choice < 0 || choice >= choiceCount(card)) return { ok: false as const, game, deltas: {} as Record<string, number> }
  const next = { ...game, answers: { ...game.answers, [playerId]: { choice, answeredAt: now } } }
  return playerIds.every((id) => next.answers[id]) ? settleTtd(next, playerIds, scores, now) : { ok: true as const, game: next, deltas: {} as Record<string, number> }
}

export function reduceTtdSmack(game: TtdGame, playerId: string, targetId: string, playerIds: string[], _scores: Record<string, number>, now = Date.now()) {
  if (game.phase !== 'question' || now > game.deadline || !playerIds.includes(playerId) || !playerIds.includes(targetId) || targetId === playerId || game.smacked.includes(playerId)) {
    return { ok: false as const, game, deltas: {} as Record<string, number> }
  }
  return {
    ok: true as const,
    game: { ...game, smacked: [...game.smacked, playerId], effect: { id: `${now}-${playerId}`, playerId, targetId } },
    deltas: { [targetId]: -200 },
  }
}

export function settleTtd(game: TtdGame, playerIds: string[], scores: Record<string, number>, now = Date.now()) {
  if (game.phase !== 'question' || (now < game.deadline && !playerIds.every((id) => game.answers[id]))) return { ok: false as const, game, deltas: {} as Record<string, number> }
  const card = game.cards[game.cursor]
  if (!card) return { ok: false as const, game, deltas: {} as Record<string, number> }
  const deltas: Record<string, number> = {}
  for (const playerId of playerIds) {
    const answer = game.answers[playerId]
    if (answer) deltas[playerId] = answerDelta(card, answer, game.startedAt)
  }
  const correct = correctChoice(card)
  const reviewAnswers = Object.fromEntries(Object.entries(game.answers).map(([playerId, answer]) => [playerId, {
    choice: answer.choice,
    correct: answer.choice === correct,
    points: deltas[playerId] ?? 0,
  }]))
  const reviewRound: TtdReviewRound = card.kind === 'madness'
    ? {
        round: game.cursor + 1,
        kind: card.kind,
        category: card.challenge.category,
        prompt: 'Mack Madness: classify it fast.',
        item: card.challenge.item,
        choices: [card.challenge.trueLabel, card.challenge.falseLabel],
        correct,
        explanation: explain(card),
        answers: reviewAnswers,
      }
    : {
        round: game.cursor + 1,
        kind: card.kind,
        category: card.question.category,
        prompt: card.question.prompt,
        choices: [...card.question.choices],
        correct,
        explanation: explain(card),
        answers: reviewAnswers,
      }
  return {
    ok: true as const,
    game: { ...game, phase: 'reveal' as const, deadline: now + REVEAL_MS, revealDeltas: deltas, review: [...(game.review ?? []), reviewRound] },
    deltas,
  }
}

export function advanceTtd(game: TtdGame, playerIds: string[], scores: Record<string, number>, now = Date.now()) {
  if (game.phase === 'opening') {
    if (now < game.deadline) return { changed: false, game, deltas: {} as Record<string, number> }
    const card = game.cards[game.cursor]
    if (!card) return { changed: true, game: { ...game, phase: 'finished' as const }, deltas: {} as Record<string, number> }
    const seconds = card.kind === 'madness' ? MADNESS_SECONDS : card.kind === 'mackback' ? 15 : CLASSIC_SECONDS
    return { changed: true, game: { ...game, phase: 'question' as const, startedAt: now, deadline: now + seconds * 1_000 }, deltas: {} as Record<string, number> }
  }
  if (game.phase === 'question') {
    const settled = settleTtd(game, playerIds, scores, now)
    return { ...settled, changed: settled.ok }
  }
  if (game.phase !== 'reveal' || now < game.deadline) return { changed: false, game, deltas: {} as Record<string, number> }
  const cursor = game.cursor + 1
  if (cursor >= game.cards.length) return { changed: true, game: { ...game, cursor, phase: 'finished' as const, answers: {}, revealDeltas: {} }, deltas: {} as Record<string, number> }
  const card = game.cards[cursor]!
  const seconds = card.kind === 'madness' ? MADNESS_SECONDS : card.kind === 'mackback' ? 15 : CLASSIC_SECONDS
  return { changed: true, game: { ...game, cursor, phase: 'question' as const, startedAt: now, deadline: now + seconds * 1_000, answers: {}, revealDeltas: {}, effect: null }, deltas: {} as Record<string, number> }
}

export function publicTtdState(game: TtdGame, _scores: Record<string, number> = {}, viewerId?: string): TtdPublicState {
  const card = game.cards[game.cursor]
  const base: TtdPublicState = {
    mode: 'trivia-takedown', phase: game.phase, index: game.phase === 'opening' ? 0 : Math.min(game.cursor + 1, game.cards.length), total: game.cards.length,
    deadline: game.deadline, answeredCount: Object.keys(game.answers).length, smacked: game.smacked, effect: game.effect,
  }
  if (game.phase === 'opening') return base
  if (game.phase === 'finished') {
    base.review = game.review ?? []
    return base
  }
  if (!card) return base
  base.submitted = viewerId ? !!game.answers[viewerId] : false
  base.eligible = viewerId ? game.participants.includes(viewerId) : false
  base.kind = card.kind
  if (card.kind === 'madness') {
    base.category = card.challenge.category
    base.prompt = 'Mack Madness: classify it fast.'
    base.item = card.challenge.item
    base.choices = [card.challenge.trueLabel, card.challenge.falseLabel]
  } else {
    base.category = card.question.category
    base.prompt = card.question.prompt
    base.choices = [...card.question.choices]
  }
  if (game.phase === 'reveal') {
    base.correct = correctChoice(card)
    base.explanation = explain(card)
    base.answers = Object.fromEntries(Object.entries(game.answers).map(([id, answer]) => [id, {
      choice: answer.choice, correct: answer.choice === correctChoice(card), points: game.revealDeltas[id] ?? 0,
    }]))
  }
  return base
}
