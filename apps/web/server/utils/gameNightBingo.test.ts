import { describe, expect, it } from 'vitest'
import { buildCard, completedLines } from '../../../../packages/games/src/games/bingo/logic'
import { createBingoGame, publicBingoState, reduceBingoCall, reduceBingoClaim } from './gameNightBingo'

describe('server-hosted Bingo', () => {
  it('keeps cards reconnect-stable and rejects claims until a called line is complete', () => {
    const playerIds = ['p1', 'p2', 'p3', 'p4']
    let game = createBingoGame('room-3', playerIds, 30_000, 'party', 3)
    const p1 = publicBingoState(game, 'room-3', 'p1')
    expect(p1.card).toEqual(buildCard('room-3', 'p1', game.pool, 3))
    expect(publicBingoState(game, 'room-3', 'p1').card).toEqual(p1.card)
    expect(reduceBingoClaim(game, 'p1').ok).toBe(false)
    expect(reduceBingoCall(game, 'p2', 'p1').ok).toBe(false)

    const card = buildCard('room-3', 'p1', game.pool, 3)
    const won = new Set<string>()
    for (const item of game.order) {
      game = reduceBingoCall(game, 'p1', 'p1').game
      const publicState = publicBingoState(game, 'room-3', 'p1')
      for (const line of completedLines(card, new Set(publicState.called))) won.add(String(line[0]))
      if (won.size) break
    }
    const result = reduceBingoClaim(game, 'p1')
    expect(result.ok).toBe(true)
    expect(result.game.phase).toBe('results')
    expect(result.deltas.p1).toBeGreaterThan(0)
  })
})
