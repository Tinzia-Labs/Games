import { describe, expect, it } from 'vitest'
import { chooseSpatialTarget, type FocusRect } from './spatialNavigation'

const rect = (left: number, top: number, width = 100, height = 80): FocusRect => ({ left, top, width, height })

describe('chooseSpatialTarget', () => {
  it('chooses the nearest candidate in the requested direction', () => {
    const current = { id: 'current', rect: rect(0, 0) }
    const near = { id: 'near', rect: rect(140, 10) }
    const far = { id: 'far', rect: rect(350, 0) }
    const above = { id: 'above', rect: rect(0, -100) }
    expect(chooseSpatialTarget(current.rect, [near, far, above], 'right')?.id).toBe('near')
  })

  it('uses cross-axis distance to prefer a tile in the same row', () => {
    const current = rect(0, 0)
    const sameRow = { id: 'same-row', rect: rect(140, 0) }
    const diagonal = { id: 'diagonal', rect: rect(105, 210) }
    expect(chooseSpatialTarget(current, [diagonal, sameRow], 'right')?.id).toBe('same-row')
  })

  it('returns null when no candidate is in that direction', () => {
    expect(chooseSpatialTarget(rect(0, 0), [{ id: 'left', rect: rect(-130, 0) }], 'right')).toBeNull()
  })
})
