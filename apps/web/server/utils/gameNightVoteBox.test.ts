import { describe, expect, it } from 'vitest'
import { advanceVoteBox, createVoteBoxGame, publicVoteBoxState, reduceVoteBoxAnswer, reduceVoteBoxRating } from './gameNightVoteBox'

describe('server-hosted VoteBox', () => {
  const players = ['p1', 'p2', 'p3', 'p4']

  it('withholds guess answers and awards points only when the round is revealed', () => {
    const game = createVoteBoxGame('room-1', players, 10_000)
    const before = publicVoteBoxState(game, 'p1')
    expect(before.kind).toBe('guess')
    expect(before.correctIndex).toBeUndefined()

    let current = game
    let awarded: Record<string, number> = {}
    for (const player of players) {
      const result = reduceVoteBoxAnswer(current, player, game.rounds[0]!.kind === 'guess' ? game.rounds[0]!.correctIndex : 0, 10_100)
      expect(result.ok).toBe(true)
      current = result.game
      awarded = result.deltas
    }

    expect(current.phase).toBe('reveal')
    expect(publicVoteBoxState(current, 'p1').correctIndex).toBe(2)
    expect(awarded).toEqual({ p1: 1, p2: 1, p3: 1, p4: 1 })
    expect(game.rounds.filter(round => round.kind === 'guess').map(round => round.options[0])).not.toContain('Option A')
    expect(game.rounds.filter(round => round.kind === 'guess').some(round => round.correctIndex !== 0)).toBe(true)
    expect(reduceVoteBoxAnswer(current, 'late-player', 0, 10_200).ok).toBe(false)
  })

  it('accepts complete in-range ratings then advances to the next server-owned round', () => {
    const start = createVoteBoxGame('room-2', players, 20_000)
    let guess = start
    for (const player of players) guess = reduceVoteBoxAnswer(guess, player, 0, 20_100).game
    const rated = advanceVoteBox(guess, 25_101)
    expect(rated.game.phase).toBe('rate')
    const submitted = reduceVoteBoxRating(rated.game, 'p1', { art: 8, pose: 7, pref: 9 }, 25_200)
    expect(submitted.ok).toBe(true)
    expect(reduceVoteBoxRating(submitted.game, 'p2', { art: 11, pose: 7, pref: 9 }, 25_300).ok).toBe(false)
  })
})
