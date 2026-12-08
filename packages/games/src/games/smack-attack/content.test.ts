import { describe, expect, it } from 'vitest'
import { importQuestionPack } from './content'

const valid = {
  format: 'smack-attack-question-pack', version: 1, title: 'My deck', license: 'CC BY 4.0', rightsConfirmed: true,
  questions: [{ id: 'q1', category: 'Science', difficulty: 'easy', intro: 'Ready?', prompt: 'Question?', choices: ['A', 'B', 'C', 'D'], correct: 1, explanation: 'Because.', license: 'CC BY 4.0', provenance: [{ url: 'https://example.org/fact' }] }],
}

describe('question pack import', () => {
  it('accepts a rights-confirmed pack and supplies supported format defaults', () => {
    const result = importQuestionPack(valid)
    expect(result.errors).toEqual([])
    expect(result.questions[0]).toMatchObject({ id: 'q1', title: 'Question?', language: 'en', pointValue: 1000, verificationStatus: 'unverified' })
  })
  it('rejects packs without rights confirmation and malformed questions', () => {
    expect(importQuestionPack({ ...valid, rightsConfirmed: false }).errors[0]).toMatch(/rights/)
    expect(importQuestionPack({ ...valid, questions: [{ ...valid.questions[0], choices: ['A'] }] }).errors.join(' ')).toMatch(/four/)
  })
  it('deduplicates identifiers and repeated question wording', () => {
    const result = importQuestionPack({ ...valid, questions: [valid.questions[0], valid.questions[0]] }, ['q1'])
    expect(result.duplicates).toEqual(['q1', 'q1'])
    expect(result.questions).toHaveLength(0)
    const samePrompt = importQuestionPack({ ...valid, questions: [valid.questions[0], { ...valid.questions[0], id: 'q2' }] })
    expect(samePrompt.duplicates).toEqual(['q2'])
  })
})
