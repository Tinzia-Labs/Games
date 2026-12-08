import { BINGO_PACKS, buildCard, callOrder, completedLines, placePoints, verifyClaim, type BingoSize, type Winner } from '../../../../packages/games/src/games/bingo/logic'

export interface BingoGame {
  version: 1
  mode: 'bingo'
  seed: string
  participants: string[]
  packKey: string
  packName: string
  pool: string[]
  size: BingoSize
  order: string[]
  calledCount: number
  phase: 'calling' | 'results'
  winners: Winner[]
}

export function createBingoGame(_seed: string, playerIds: string[], _now = Date.now(), packKey = 'party', size: BingoSize = 5): BingoGame {
  const pack = BINGO_PACKS.find((item) => item.key === packKey) ?? BINGO_PACKS[0]!
  const pool = [...pack.items]
  return { version: 1, mode: 'bingo', seed: _seed, participants: [...playerIds], packKey: pack.key, packName: pack.name, pool, size, order: callOrder(_seed, pool), calledCount: 0, phase: 'calling', winners: [] }
}

export function reduceBingoCall(game: BingoGame, actorId: string, leaderId: string) {
  if (game.phase !== 'calling' || actorId !== leaderId || !game.participants.includes(actorId) || game.calledCount >= game.order.length) return { ok: false as const, game }
  const calledCount = game.calledCount + 1
  return { ok: true as const, game: { ...game, calledCount, ...(calledCount >= game.order.length ? { phase: 'results' as const } : {}) } }
}

export function reduceBingoClaim(game: BingoGame, playerId: string, playerName = playerId) {
  if (game.phase !== 'calling' || !game.participants.includes(playerId) || game.winners.some((winner) => winner.pid === playerId)) return { ok: false as const, game, deltas: {} as Record<string, number> }
  const called = new Set(game.order.slice(0, game.calledCount))
  if (!verifyClaim(game.seed ?? '', playerId, game.pool, game.size, called)) return { ok: false as const, game, deltas: {} as Record<string, number> }
  const winner: Winner = { pid: playerId, name: playerName, place: game.winners.length + 1 }
  return { ok: true as const, game: { ...game, phase: 'results' as const, winners: [...game.winners, winner] }, deltas: { [playerId]: placePoints(winner.place) } }
}

export interface BingoPublicState {
  mode: 'bingo'
  phase: 'calling' | 'results'
  index: number
  total: number
  packName: string
  size: BingoSize
  called: string[]
  last: string | null
  winners: Winner[]
  eligible: boolean
  canClaim: boolean
  card: ReturnType<typeof buildCard> | null
}

export function publicBingoState(game: BingoGame, seed: string, viewerId?: string): BingoPublicState {
  const called = game.order.slice(0, game.calledCount)
  const eligible = viewerId ? game.participants.includes(viewerId) : false
  const card = eligible && viewerId ? buildCard(seed, viewerId, game.pool, game.size) : null
  return {
    mode: 'bingo' as const,
    phase: game.phase,
    index: game.calledCount,
    total: game.order.length,
    packName: game.packName,
    size: game.size,
    called,
    last: called.at(-1) ?? null,
    winners: game.winners,
    eligible,
    canClaim: !!card && completedLines(card, new Set(called)).length > 0,
    card,
  }
}
