export type SpatialDirection = 'up' | 'down' | 'left' | 'right'

export interface FocusRect {
  left: number
  top: number
  width: number
  height: number
}

export interface FocusCandidate<T = unknown> {
  id: T
  rect: FocusRect
}

/** Pick the closest focus target in one direction, favoring targets in the same row or column. */
export function chooseSpatialTarget<T>(
  current: FocusRect,
  candidates: FocusCandidate<T>[],
  direction: SpatialDirection,
): FocusCandidate<T> | null {
  const cx = current.left + current.width / 2
  const cy = current.top + current.height / 2
  let best: FocusCandidate<T> | null = null
  let bestScore = Infinity

  for (const candidate of candidates) {
    const tx = candidate.rect.left + candidate.rect.width / 2
    const ty = candidate.rect.top + candidate.rect.height / 2
    const dx = tx - cx
    const dy = ty - cy
    const primary = direction === 'left' ? -dx : direction === 'right' ? dx : direction === 'up' ? -dy : dy
    if (primary <= 1) continue
    const cross = direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx)
    const score = primary + cross * 1.65 + Math.hypot(dx, dy) * 0.08
    if (score < bestScore) {
      best = candidate
      bestScore = score
    }
  }
  return best
}
