import { describe, expect, it } from 'vitest'
import {
  canAttack,
  createEpisode,
  parseMadnessEventKey,
  parseSmackEventKey,
  publicQuestion,
  resolveAttack,
  scoreFinaleAnswer,
  scoreTriviaAnswer,
} from './logic'
import { MACKBACK_BANK, MACK_MADNESS_BANK, QUESTION_BANK, VERIFIED_MACKBACK_BANK, VERIFIED_MACK_MADNESS_BANK, VERIFIED_STARTER_BANK, questionCountsByCategory } from './questions'

describe('Trivia Takedown rules', () => {
  it('parses prefixed relay keys for sabotage and finale events', () => {
    expect(parseSmackEventKey('smack/r-1/attacker/target')).toEqual({ turnId: 'r-1', attacker: 'attacker', target: 'target' })
    expect(parseMadnessEventKey('madness/3/player-1')).toEqual({ index: 3, playerId: 'player-1' })
    expect(parseSmackEventKey('smack/r-1')).toBeNull()
  })
  it('ships the full original question libraries', () => {
    expect(QUESTION_BANK.length).toBeGreaterThanOrEqual(100)
    expect(MACKBACK_BANK.length).toBeGreaterThanOrEqual(30)
    expect(new Set(QUESTION_BANK.map((q) => q.id)).size).toBe(QUESTION_BANK.length)
    const verified = QUESTION_BANK.filter((q) => q.verificationStatus === 'verified')
    expect(verified.length).toBeGreaterThanOrEqual(10)
    expect(verified.every((q) => q.provenance?.some((source) => source.url.startsWith('https://')))).toBe(true)
    expect(VERIFIED_STARTER_BANK).toHaveLength(330)
    expect(VERIFIED_MACKBACK_BANK).toHaveLength(100)
    expect(MACK_MADNESS_BANK).toHaveLength(200)
    expect(VERIFIED_MACK_MADNESS_BANK).toHaveLength(200)
    expect(new Set(MACK_MADNESS_BANK.map((challenge) => challenge.id)).size).toBe(MACK_MADNESS_BANK.length)
    expect(VERIFIED_MACK_MADNESS_BANK.every((challenge) => challenge.provenance?.some((source) => source.url.startsWith('https://')))).toBe(true)
    expect(Object.values(questionCountsByCategory).reduce((total, row) => total + row.total, 0)).toBe(QUESTION_BANK.length + MACKBACK_BANK.length + MACK_MADNESS_BANK.length)
  })
  it('builds a replay-stable episode without duplicate regular questions', () => {
    const a = createEpisode('room-123', { questionCount: 10, bonusFrequency: 'normal' })
    const b = createEpisode('room-123', { questionCount: 10, bonusFrequency: 'normal' })
    expect(a).toEqual(b)
    expect(a.regular).toHaveLength(10)
    expect(new Set(a.regular.map((q) => q.id)).size).toBe(10)
    expect(a.bonuses.length).toBeGreaterThanOrEqual(1)
    expect(a.bonuses.length).toBeLessThanOrEqual(2)
    expect(a.regular.every((q) => q.verificationStatus === 'verified')).toBe(true)
    expect(a.bonuses.every((q) => q.verificationStatus === 'verified')).toBe(true)
  })

  it('scores correct answers by remaining time and subtracts for wrong answers', () => {
    expect(scoreTriviaAnswer({ choice: 1, correct: 1, elapsedMs: 0, timerSeconds: 20, basePoints: 1000 })).toBe(1000)
    expect(scoreTriviaAnswer({ choice: 1, correct: 1, elapsedMs: 10_000, timerSeconds: 20, basePoints: 1000 })).toBe(750)
    expect(scoreTriviaAnswer({ choice: 0, correct: 1, elapsedMs: 0, timerSeconds: 20, basePoints: 1000 })).toBe(-300)
    expect(scoreTriviaAnswer({ choice: null, correct: 1, elapsedMs: 20_000, timerSeconds: 20, basePoints: 1000 })).toBe(0)
  })

  it('never puts the answer key in the synchronized question shown to phones', () => {
    const question = createEpisode('room-123', { questionCount: 1, bonusFrequency: 'off' }).regular[0]!
    const published = publicQuestion(question)
    expect(published).not.toHaveProperty('correct')
    expect(published).toHaveProperty('choices')
    expect(published).toHaveProperty('explanation', null)
  })

  it('rejects self, submitted, disconnected, empty-charge and concurrent attacks', () => {
    const base = { attacker: 'a', target: 'b', submitted: new Set<string>(), connected: new Set(['a', 'b']), charges: new Map([['a', 1]]), activeAttack: null }
    expect(canAttack(base)).toBe(true)
    expect(canAttack({ ...base, target: 'a' })).toBe(false)
    expect(canAttack({ ...base, submitted: new Set(['b']) })).toBe(false)
    expect(canAttack({ ...base, connected: new Set(['a']) })).toBe(false)
    expect(canAttack({ ...base, charges: new Map([['a', 0]]) })).toBe(false)
    expect(canAttack({ ...base, activeAttack: { attacker: 'c', target: 'd' } })).toBe(false)
  })

  it('transfers sabotage points once, reversing direction for a correct save', () => {
    expect(resolveAttack({ attackerScore: 1000, victimScore: 3000, victimCorrect: false, amount: 2000 })).toEqual({ attackerScore: 3000, victimScore: 1000 })
    expect(resolveAttack({ attackerScore: 1000, victimScore: 3000, victimCorrect: true, amount: 2000 })).toEqual({ attackerScore: -1000, victimScore: 5000 })
  })

  it('pays a 60-second finale with rising streak multipliers and a high-value final prompt', () => {
    expect(scoreFinaleAnswer({ correct: true, streak: 0, value: 100 })).toEqual({ points: 100, streak: 1, multiplier: 1 })
    expect(scoreFinaleAnswer({ correct: true, streak: 2, value: 100 })).toEqual({ points: 200, streak: 3, multiplier: 2 })
    expect(scoreFinaleAnswer({ correct: false, streak: 4, value: 100 })).toEqual({ points: -100, streak: 0, multiplier: 1 })
    expect(scoreFinaleAnswer({ correct: true, streak: 0, value: 1000 })).toEqual({ points: 1000, streak: 1, multiplier: 1 })
  })
})
