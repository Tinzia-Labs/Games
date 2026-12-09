import { describe, expect, it } from 'vitest'
import { advanceTtd, createTtdGame, publicTtdState, reduceTtdAnswer, reduceTtdSmack, settleTtd, type TtdGame } from './gameNightTtd'

function questionGame(seed: string, playerIds: string[], now = 1_000) {
  const opening = createTtdGame(seed, playerIds, now)
  return advanceTtd(opening, playerIds, {}, opening.deadline).game
}

describe('server-hosted Trivia Takedown reducer', () => {
  it('holds back the first question until the silent show opening has played', () => {
    const game = createTtdGame('opening', ['p1', 'p2'], 1_000)
    const opening = publicTtdState(game, {}, 'p1')
    expect(game.phase).toBe('opening')
    expect(opening).toMatchObject({ phase: 'opening', index: 0, total: game.cards.length })
    expect(opening).not.toHaveProperty('choices')
    expect(opening).not.toHaveProperty('correct')
    expect(reduceTtdAnswer(game, 'p1', 0, ['p1', 'p2'], {}, 1_100).ok).toBe(false)
    expect(reduceTtdSmack(game, 'p1', 'p2', ['p1', 'p2'], {}, 1_100).ok).toBe(false)

    const early = advanceTtd(game, ['p1', 'p2'], {}, game.deadline - 1)
    expect(early.changed).toBe(false)
    expect(early.game.phase).toBe('opening')
    const started = advanceTtd(game, ['p1', 'p2'], {}, game.deadline)
    expect(started.changed).toBe(true)
    expect(started.game.phase).toBe('question')
    expect(publicTtdState(started.game, {}, 'p1')).toHaveProperty('choices')
  })

  it('hides the answer until reveal and scores only server-validated choices', () => {
    const game = questionGame('seed', ['p1', 'p2'])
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
    const game = questionGame('seed', ['p1', 'p2'])
    const first = reduceTtdAnswer(game, 'p1', 0, ['p1', 'p2'], {}, 1_100)
    expect(reduceTtdAnswer(first.game, 'p1', 1, ['p1', 'p2'], {}, 1_200).ok).toBe(false)
    expect(reduceTtdAnswer(game, 'p1', 8, ['p1', 'p2'], {}, 1_100).ok).toBe(false)
    expect(reduceTtdAnswer(game, 'p1', 0, ['p1', 'p2'], {}, game.deadline + 1).ok).toBe(false)
  })

  it('advances timed rounds and permits only one server-scored smack per player', () => {
    const game = questionGame('seed', ['p1', 'p2'])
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

  it('keeps a private round transcript until the full episode is ready to review', () => {
    const game: TtdGame = {
      version: 1,
      participants: ['p1', 'p2'],
      cards: [{ kind: 'classic', question: {
        id: 'review-q1', category: 'Test', difficulty: 'easy', intro: '',
        prompt: 'Which answer is right?', choices: ['A', 'B', 'C', 'D'],
        correct: 2, explanation: 'C is right.',
      } }],
      cursor: 0,
      phase: 'question',
      startedAt: 100,
      deadline: 20_100,
      answers: {
        p1: { choice: 2, answeredAt: 110 },
        p2: { choice: 1, answeredAt: 150 },
      },
      smacked: [],
      effect: null,
      revealDeltas: {},
      review: [],
    }

    const reveal = settleTtd(game, ['p1', 'p2'], {}, 150)
    expect(reveal.game.phase).toBe('reveal')
    expect(publicTtdState(reveal.game, reveal.deltas, 'p1')).not.toHaveProperty('review')

    const finished = advanceTtd(reveal.game, ['p1', 'p2'], {}, reveal.game.deadline).game
    expect(finished.phase).toBe('finished')
    expect(publicTtdState(finished, {}, 'p1').review).toEqual([{
      round: 1,
      kind: 'classic',
      category: 'Test',
      prompt: 'Which answer is right?',
      choices: ['A', 'B', 'C', 'D'],
      correct: 2,
      explanation: 'C is right.',
      answers: {
        p1: { choice: 2, correct: true, points: 1000 },
        p2: { choice: 1, correct: false, points: -300 },
      },
    }])
  })
})
