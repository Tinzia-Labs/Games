import { describe, expect, it } from 'vitest'
import { advanceTtd, createTtdGame, publicTtdState, reduceTtdAnswer, reduceTtdSmack, settleTtd } from './gameNightTtd'

describe('server-hosted Trivia Takedown reducer', () => {
  it('hides the answer until reveal and scores only server-validated choices', () => {
    const game = createTtdGame('seed', ['p1', 'p2'], 1_000)
    expect(game.cards.filter(card => card.kind === 'mackback').length).toBeGreaterThan(0)
    expect(game.cards.slice(-5).every(card => card.kind === 'madness')).toBe(true)
    const question = publicTtdState(game, {})
    expect(question).not.toHaveProperty('correct')
    expect(question).not.toHaveProperty('explanation')
    const answer = game.cards[0]!.kind === 'madness' ? 0 : game.cards[0]!.question.correct
    const result = reduceTtdAnswer(game, 'p1', answer, ['p1', 'p2'], {}, 1_200)
    expect(result.ok).toBe(true)
    expect(result.deltas).toEqual({})
    const second = reduceTtdAnswer(result.game, 'p2', answer, ['p1', 'p2'], {}, 1_300)
    expect(second.game.phase).toBe('reveal')
    expect(second.deltas.p1).toBeGreaterThan(0)
    expect(publicTtdState(second.game, second.deltas)).toHaveProperty('correct')
  })

  it('rejects duplicate, invalid and late answers', () => {
    const game = createTtdGame('seed', ['p1', 'p2'], 1_000)
    const first = reduceTtdAnswer(game, 'p1', 0, ['p1', 'p2'], {}, 1_100)
    expect(reduceTtdAnswer(first.game, 'p1', 1, ['p1', 'p2'], {}, 1_200).ok).toBe(false)
    expect(reduceTtdAnswer(game, 'p1', 8, ['p1', 'p2'], {}, 1_100).ok).toBe(false)
    expect(reduceTtdAnswer(game, 'p1', 0, ['p1', 'p2'], {}, game.deadline + 1).ok).toBe(false)
  })

  it('advances timed rounds and permits only one server-scored smack per player', () => {
    const game = createTtdGame('seed', ['p1', 'p2'], 1_000)
    const hit = reduceTtdSmack(game, 'p1', 'p2', ['p1', 'p2'], {}, 1_100)
    expect(hit.ok).toBe(true)
    expect(hit.deltas.p2).toBe(-200)
    expect(reduceTtdSmack(hit.game, 'p1', 'p2', ['p1', 'p2'], hit.deltas, 1_200).ok).toBe(false)
    const answered = reduceTtdAnswer(hit.game, 'p2', 0, ['p1', 'p2'], hit.deltas, 1_300)
    const settled = settleTtd(answered.game, ['p1', 'p2'], hit.deltas, answered.game.deadline)
    expect(settled.game.phase).toBe('reveal')
    expect(settled.deltas.p2).toBeDefined()
    expect(settled.game.cards.length).toBeGreaterThan(10)
    const next = advanceTtd(settled.game, ['p1', 'p2'], {}, settled.game.deadline)
    expect(next.changed).toBe(true)
    expect(next.game.cursor).toBe(1)
  })
})
