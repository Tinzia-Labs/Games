import { describe, expect, it } from 'vitest'
import { FICTIONAL_COMMERCIALS } from './productionContent'
import { CONTEXTUAL_DIALOGUE } from './contextualDialogue'

describe('episode content inventory', () => {
  it('keeps the new commercial sketches and their jingle cues available for Studio preview', () => {
    const newSketches = FICTIONAL_COMMERCIALS.filter((commercial) => ['meeting-mute', 'spare-room-museum', 'pantry-restocker'].includes(commercial.id))
    expect(newSketches).toHaveLength(3)
    expect(new Set(newSketches.map((commercial) => commercial.jingle)).size).toBe(3)
    expect(newSketches.every((commercial) => commercial.beats.length === 3 && commercial.beats.every((beat) => beat.line))).toBe(true)
  })

  it('keeps fresh unique contextual reactions for recurring gameplay events', () => {
    const expected = ['all-correct-13', 'all-incorrect-13', 'only-one-correct-11', 'timeout-13', 'winning-streak-10', 'losing-streak-09', 'comeback-14', 'successful-sabotage-12', 'failed-sabotage-15']
    const actual = Object.values(CONTEXTUAL_DIALOGUE).flat().map((line) => line.id)
    for (const id of expected) expect(actual).toContain(id)
    expect(new Set(actual).size).toBe(actual.length)
  })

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
