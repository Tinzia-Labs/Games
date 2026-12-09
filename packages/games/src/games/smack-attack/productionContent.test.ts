import { describe, expect, it } from 'vitest'
import { FICTIONAL_COMMERCIALS } from './productionContent'
import { CONTEXTUAL_DIALOGUE } from './contextualDialogue'

describe('episode content inventory', () => {
  it('includes the original PTO pardon sketch with its own playable jingle', () => {
    const sketch = FICTIONAL_COMMERCIALS.find((commercial) => commercial.id === 'pto-pardon')
    expect(sketch).toMatchObject({ jingle: 'jingle-pardon', visual: 'remote' })
    expect(sketch?.beats).toHaveLength(3)
    expect(sketch?.beats.every((beat) => Boolean(beat.line))).toBe(true)
  })

  it('keeps enough close-finish lines for an episode without immediate repeats', () => {
    expect(CONTEXTUAL_DIALOGUE['close-finish']).toHaveLength(10)
    expect(new Set(CONTEXTUAL_DIALOGUE['close-finish'].map((line) => line.assetId)).size).toBe(10)
  })

  it('includes distinct reactions for sudden lead changes and ties', () => {
    expect(CONTEXTUAL_DIALOGUE['lead-change']).toHaveLength(12)
    expect(new Set(CONTEXTUAL_DIALOGUE['lead-change'].map((line) => line.assetId)).size).toBe(12)
    expect(CONTEXTUAL_DIALOGUE.tie).toHaveLength(15)
    expect(new Set(CONTEXTUAL_DIALOGUE.tie.map((line) => line.assetId)).size).toBe(15)
  })
})
