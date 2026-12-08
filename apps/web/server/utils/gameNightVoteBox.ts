export type VoteBoxRound =
  | { kind: 'guess'; subject: string; prompt: string; options: string[]; correctIndex: number; timerSeconds: number }
  | { kind: 'rate'; subject: string; prompt: string; categories: Array<{ id: string; label: string }>; min: number; max: number; step: number; timerSeconds: number }

export type VoteBoxAnswer = { choice: number } | { ratings: Record<string, number> }
export interface VoteBoxGame {
  version: 1
  mode: 'votebox'
  participants: string[]
  rounds: VoteBoxRound[]
  cursor: number
  phase: 'guess' | 'rate' | 'reveal' | 'finished'
  startedAt: number
  deadline: number
  pausedRemainingMs?: number
  answers: Record<string, VoteBoxAnswer>
}

export interface VoteBoxPublicState {
  mode: 'votebox'
  phase: VoteBoxGame['phase']
  index: number
  total: number
  deadline: number
  kind?: VoteBoxRound['kind']
  subject?: string
  prompt?: string
  options?: string[]
  ratingCategories?: Array<{ id: string; label: string; min: number; max: number; step: number }>
  ratingAverages?: Record<string, number>
  correctIndex?: number
  answerCount: number
  submitted: boolean
  eligible: boolean
}

const REVEAL_MS = 5_000
const VOTEBOX_ROUNDS: VoteBoxRound[] = [
  { kind: 'guess', subject: 'Office folklore', prompt: 'Which desk item is most likely to start an office feud?', options: ['A mysteriously warm stapler', 'The last working marker', 'A mug in the sink since Tuesday', 'The chair that squeaks during silence'], correctIndex: 2, timerSeconds: 20 },
  { kind: 'rate', subject: 'Office folklore', prompt: 'Rate the office feud potential', categories: [{ id: 'art', label: 'Drama' }, { id: 'pose', label: 'Plausibility' }, { id: 'pref', label: 'Would you intervene?' }], min: 1, max: 10, step: 1, timerSeconds: 30 },
  { kind: 'guess', subject: 'Snack emergency', prompt: 'The meeting runs long. Which snack vanishes first?', options: ['The emergency chocolate', 'Plain rice cakes', 'Someone’s labeled yogurt', 'The decorative bowl of mints'], correctIndex: 0, timerSeconds: 20 },
  { kind: 'rate', subject: 'Snack emergency', prompt: 'Rate this snack emergency', categories: [{ id: 'art', label: 'Urgency' }, { id: 'pose', label: 'Snack appeal' }, { id: 'pref', label: 'Shareability' }], min: 1, max: 10, step: 1, timerSeconds: 30 },
  { kind: 'guess', subject: 'The group chat', prompt: 'Who sends “quick question” and then disappears for three hours?', options: ['The project manager', 'The person with 47 unread messages', 'The one who started the chat', 'Everybody, eventually'], correctIndex: 3, timerSeconds: 20 },
  { kind: 'rate', subject: 'The group chat', prompt: 'Rate the group chat energy', categories: [{ id: 'art', label: 'Chaos' }, { id: 'pose', label: 'Charm' }, { id: 'pref', label: 'Mute-worthy?' }], min: 1, max: 10, step: 1, timerSeconds: 30 },
]

function phaseFor(round: VoteBoxRound): 'guess' | 'rate' { return round.kind }
function current(game: VoteBoxGame) { return game.rounds[game.cursor] }
function complete(game: VoteBoxGame, players: string[]) { return players.every((id) => game.answers[id]) }

export function createVoteBoxGame(_seed: string, playerIds: string[], now = Date.now()): VoteBoxGame {
  return { version: 1, mode: 'votebox', participants: [...playerIds], rounds: VOTEBOX_ROUNDS.map((round) => ({ ...round })), cursor: 0, phase: 'guess', startedAt: now, deadline: now + 20_000, answers: {} }
}

function reveal(game: VoteBoxGame, players: string[], now: number) {
  const updated = { ...game, phase: 'reveal' as const, deadline: now + REVEAL_MS }
  const round = current(game)
  const deltas: Record<string, number> = {}
  if (round?.kind === 'guess') for (const playerId of players) {
    const answer = updated.answers[playerId]
    if (answer && 'choice' in answer && answer.choice === round.correctIndex) deltas[playerId] = 1
  }
  return { game: updated, deltas }
}

export function reduceVoteBoxAnswer(game: VoteBoxGame, playerId: string, choice: number, now = Date.now()) {
  const round = current(game)
  if (game.phase !== 'guess' || now > game.deadline || !game.participants.includes(playerId) || game.answers[playerId] || round?.kind !== 'guess' || !Number.isInteger(choice) || choice < 0 || choice >= round.options.length) return { ok: false as const, game, deltas: {} as Record<string, number> }
  const next = { ...game, answers: { ...game.answers, [playerId]: { choice } } }
  if (!complete(next, game.participants)) return { ok: true as const, game: next, deltas: {} as Record<string, number> }
  return { ok: true as const, ...reveal(next, game.participants, now) }
}

export function reduceVoteBoxRating(game: VoteBoxGame, playerId: string, ratings: Record<string, number>, now = Date.now()) {
  const round = current(game)
  if (game.phase !== 'rate' || now > game.deadline || !game.participants.includes(playerId) || game.answers[playerId] || round?.kind !== 'rate') return { ok: false as const, game, deltas: {} as Record<string, number> }
  const ids = round.categories.map((category) => category.id)
  if (Object.keys(ratings).length !== ids.length || ids.some((id) => !Number.isInteger(ratings[id]) || ratings[id]! < round.min || ratings[id]! > round.max || (ratings[id]! - round.min) % round.step !== 0)) return { ok: false as const, game, deltas: {} as Record<string, number> }
  const next = { ...game, answers: { ...game.answers, [playerId]: { ratings: { ...ratings } } } }
  if (!complete(next, game.participants)) return { ok: true as const, game: next, deltas: {} as Record<string, number> }
  return { ok: true as const, ...reveal(next, game.participants, now) }
}

export function advanceVoteBox(game: VoteBoxGame, now = Date.now()) {
  if (game.phase === 'finished') return { changed: false, game, deltas: {} as Record<string, number> }
  if (game.phase === 'guess' || game.phase === 'rate') {
    if (now < game.deadline) return { changed: false, game, deltas: {} as Record<string, number> }
    const settled = reveal(game, game.participants, now)
    return { changed: true, ...settled }
  }
  if (now < game.deadline) return { changed: false, game, deltas: {} as Record<string, number> }
  const cursor = game.cursor + 1
  if (cursor >= game.rounds.length) return { changed: true, game: { ...game, cursor, phase: 'finished' as const, answers: {} }, deltas: {} as Record<string, number> }
  const round = game.rounds[cursor]!
  return { changed: true, game: { ...game, cursor, phase: phaseFor(round), startedAt: now, deadline: now + round.timerSeconds * 1_000, answers: {} }, deltas: {} as Record<string, number> }
}

export function publicVoteBoxState(game: VoteBoxGame, viewerId?: string): VoteBoxPublicState {
  const round = current(game)
  const state: VoteBoxPublicState = { mode: 'votebox', phase: game.phase, index: Math.min(game.cursor + 1, game.rounds.length), total: game.rounds.length, deadline: game.deadline, answerCount: Object.keys(game.answers).length, submitted: viewerId ? !!game.answers[viewerId] : false, eligible: viewerId ? game.participants.includes(viewerId) : false }
  if (!round || game.phase === 'finished') return state
  state.kind = round.kind
  state.subject = round.subject
  state.prompt = round.prompt
  if (round.kind === 'guess') {
    state.options = [...round.options]
    if (game.phase === 'reveal') state.correctIndex = round.correctIndex
  } else {
    state.ratingCategories = round.categories.map((category) => ({ ...category, min: round.min, max: round.max, step: round.step }))
    if (game.phase === 'reveal') {
      state.ratingAverages = Object.fromEntries(round.categories.map(({ id }) => {
        const values = Object.values(game.answers).flatMap((answer) => 'ratings' in answer && typeof answer.ratings[id] === 'number' ? [answer.ratings[id]!] : [])
        return [id, values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0]
      }))
    }
  }
  return state
}
