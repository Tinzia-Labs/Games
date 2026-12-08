import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { Client } from '@libsql/client'
import { useDb } from './db'
import { advanceTtd, createTtdGame, publicTtdState, reduceTtdAnswer, reduceTtdSmack, settleTtd, type TtdGame } from './gameNightTtd'
import { advanceVoteBox, createVoteBoxGame, publicVoteBoxState, reduceVoteBoxAnswer, reduceVoteBoxRating, type VoteBoxGame } from './gameNightVoteBox'
import { createBingoGame, publicBingoState, reduceBingoCall, reduceBingoClaim, type BingoGame } from './gameNightBingo'

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const ROOM_TTL_MS = 6 * 60 * 60 * 1000
const DISCONNECT_GRACE_MS = 60_000

export type GameNightRole = 'player' | 'display'
export interface GameNightPlayer {
  id: string
  name: string
  role: GameNightRole
  connected: boolean
  score: number
  isLeader: boolean
}
export interface GameNightSnapshot {
  code: string
  status: 'lobby' | 'playing' | 'paused' | 'results' | 'ended'
  partyLeaderId: string
  selectedGame: string | null
  state: Record<string, unknown>
  revision: number
  expiresAt: number
  players: GameNightPlayer[]
  viewer: { id: string; role: GameNightRole; isLeader: boolean }
}

function capability() { return randomBytes(32).toString('base64url') }
function hash(value: string) { return createHash('sha256').update(value).digest('hex') }
function newCode() {
  return Array.from(randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('')
}
function s(v: unknown) { return String(v ?? '') }
function n(v: unknown) { return Number(v ?? 0) }
function json<T>(value: unknown, fallback: T): T {
  try { return JSON.parse(s(value)) as T } catch { return fallback }
}
function roomCode(value: unknown) {
  const code = s(value).toUpperCase()
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) throw createError({ statusCode: 400, statusMessage: 'Enter a valid six-character Game Night code.' })
  return code
}
function requireCapability(value: unknown) {
  const token = s(value).trim()
  if (token.length < 32 || token.length > 128) throw createError({ statusCode: 401, statusMessage: 'A valid Game Night connection is required.' })
  return hash(token)
}
async function client(): Promise<Client> { return (await useDb()).$client }

async function advanceTtdForRoom(code: string) {
  const c = await client()
  const now = Date.now()
  const tx = await c.transaction('write')
  try {
    const roomResult = await tx.execute({ sql: 'SELECT status, selected_game, game_state FROM game_night_rooms WHERE code = ? AND expires_at > ?', args: [code, now] })
    const room = roomResult.rows[0]
    if (!room || s(room.status) !== 'playing') { await tx.commit(); return }
    if (s(room.selected_game) === 'votebox') {
      const game = json<VoteBoxGame | null>(room.game_state, null)
      if (!game || game.version !== 1 || game.mode !== 'votebox') { await tx.commit(); return }
      const players = await tx.execute({ sql: "SELECT id, score FROM game_night_players WHERE room_code = ? AND role = 'player'", args: [code] })
      const ids = game.participants.filter((id) => players.rows.some((row) => s(row.id) === id))
      const normalized = ids.length === game.participants.length ? game : { ...game, participants: ids }
      const advanced = advanceVoteBox(normalized, now)
      if (advanced.changed || normalized !== game) {
        await tx.execute({ sql: 'UPDATE game_night_rooms SET status = ?, game_state = ?, revision = revision + 1, updated_at = ? WHERE code = ?', args: [advanced.game.phase === 'finished' ? 'results' : 'playing', JSON.stringify(advanced.game), now, code] })
        for (const [playerId, delta] of Object.entries(advanced.deltas)) await tx.execute({ sql: 'UPDATE game_night_players SET score = score + ? WHERE room_code = ? AND id = ?', args: [delta, code, playerId] })
      }
      await tx.commit()
      return
    }
    if (s(room.selected_game) !== 'smack-attack') { await tx.commit(); return }
    const game = json<TtdGame | null>(room.game_state, null)
    if (!game || game.version !== 1) { await tx.commit(); return }
    const players = await tx.execute({ sql: "SELECT id, score FROM game_night_players WHERE room_code = ? AND role = 'player'", args: [code] })
    const currentIds = players.rows.map((row) => s(row.id))
    const ids = game.participants.filter((id) => currentIds.includes(id))
    const scores = Object.fromEntries(players.rows.map((row) => [s(row.id), n(row.score)]))
    const sameParticipants = ids.length === game.participants.length && ids.every((id, index) => id === game.participants[index])
    const normalized = sameParticipants ? game : { ...game, participants: ids }
    const advanced = advanceTtd(normalized, ids, scores, now)
    if (advanced.changed || normalized !== game) {
      await tx.execute({ sql: 'UPDATE game_night_rooms SET status = ?, game_state = ?, revision = revision + 1, updated_at = ? WHERE code = ?', args: [advanced.game.phase === 'finished' ? 'results' : 'playing', JSON.stringify(advanced.game), now, code] })
      for (const [playerId, delta] of Object.entries(advanced.deltas)) {
        await tx.execute({ sql: 'UPDATE game_night_players SET score = score + ? WHERE room_code = ? AND id = ?', args: [delta, code, playerId] })
      }
    }
    await tx.commit()
  } catch (error) { await tx.rollback(); throw error }
}

export async function createGameNight(name: string) {
  const displayName = name.trim().slice(0, 32)
  if (displayName.length < 1) throw createError({ statusCode: 400, statusMessage: 'Enter your name to create a Game Night.' })
  const c = await client()
  for (let i = 0; i < 8; i++) {
    const code = newCode()
    const token = capability()
    const playerId = randomUUID()
    const now = Date.now()
    const tx = await c.transaction('write')
    try {
      await tx.execute({ sql: 'INSERT INTO game_night_rooms(code, status, party_leader_id, game_state, revision, created_at, updated_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: [code, 'lobby', playerId, '{}', 1, now, now, now + ROOM_TTL_MS] })
      await tx.execute({ sql: 'INSERT INTO game_night_players(id, room_code, display_name, role, capability_hash, connected, joined_at, last_seen_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)', args: [playerId, code, displayName, 'player', hash(token), now, now] })
      await tx.commit()
      return { code, token, playerId }
    } catch (error) {
      await tx.rollback()
      if (!String(error).toLowerCase().includes('unique')) throw error
    }
  }
  throw createError({ statusCode: 503, statusMessage: 'Could not reserve a room code. Try again.' })
}

export async function joinGameNight(codeInput: unknown, name: string, role: GameNightRole = 'player') {
  const code = roomCode(codeInput)
  const displayName = name.trim().slice(0, 32)
  if (role === 'player' && displayName.length < 1) throw createError({ statusCode: 400, statusMessage: 'Enter your name to join.' })
  const c = await client()
  const token = capability()
  const id = randomUUID()
  const now = Date.now()
  const tx = await c.transaction('write')
  try {
    const room = await tx.execute({ sql: 'SELECT status, expires_at FROM game_night_rooms WHERE code = ?', args: [code] })
    if (!room.rows.length || n(room.rows[0]?.expires_at) < now || s(room.rows[0]?.status) === 'ended') throw createError({ statusCode: 404, statusMessage: 'That Game Night is no longer available.' })
    if (role === 'player') {
      const count = await tx.execute({ sql: "SELECT COUNT(*) AS count FROM game_night_players WHERE room_code = ? AND role = 'player'", args: [code] })
      if (n(count.rows[0]?.count) >= 30) throw createError({ statusCode: 409, statusMessage: 'This Game Night is full.' })
    }
    await tx.execute({ sql: 'INSERT INTO game_night_players(id, room_code, display_name, role, capability_hash, connected, joined_at, last_seen_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)', args: [id, code, role === 'display' ? 'TV display' : displayName, role, hash(token), now, now] })
    await tx.execute({ sql: 'UPDATE game_night_rooms SET updated_at = ?, expires_at = ? WHERE code = ?', args: [now, now + ROOM_TTL_MS, code] })
    await tx.commit()
    return { code, token, playerId: id }
  } catch (error) {
    await tx.rollback()
    throw error
  }
}

export async function gameNightSnapshot(codeInput: unknown, tokenInput: unknown): Promise<GameNightSnapshot> {
  const code = roomCode(codeInput)
  const tokenHash = requireCapability(tokenInput)
  await advanceTtdForRoom(code)
  const c = await client()
  const result = await c.execute({ sql: 'SELECT id, display_name, role, capability_hash, connected, score, last_seen_at, party_leader_id, status, selected_game, game_state, revision, expires_at FROM game_night_rooms JOIN game_night_players ON game_night_players.room_code = game_night_rooms.code WHERE code = ? AND expires_at > ?', args: [code, Date.now()] })
  const rows = result.rows
  if (!rows.length) throw createError({ statusCode: 404, statusMessage: 'That Game Night has expired or does not exist.' })
  const viewer = rows.find((row) => s(row.capability_hash) === tokenHash)
  if (!viewer) throw createError({ statusCode: 403, statusMessage: 'This device is not connected to that Game Night.' })
  const leaderId = s(rows[0]?.party_leader_id)
  return {
    code,
    status: s(rows[0]?.status) as GameNightSnapshot['status'],
    partyLeaderId: leaderId,
    selectedGame: rows[0]?.selected_game == null ? null : s(rows[0].selected_game),
    state: (() => {
      const gameId = s(rows[0]?.selected_game)
      if (gameId === 'smack-attack') {
        const privateState = json<TtdGame | null>(rows[0]?.game_state, null)
        return privateState?.version === 1 && Array.isArray(privateState.cards) ? publicTtdState(privateState, {}, s(viewer.id)) as unknown as Record<string, unknown> : {}
      }
      if (gameId === 'votebox') {
        const privateState = json<VoteBoxGame | null>(rows[0]?.game_state, null)
        return privateState?.version === 1 && privateState.mode === 'votebox' ? publicVoteBoxState(privateState, s(viewer.id)) as unknown as Record<string, unknown> : {}
      }
      if (gameId === 'bingo') {
        const privateState = json<BingoGame | null>(rows[0]?.game_state, null)
        return privateState?.version === 1 && privateState.mode === 'bingo' ? publicBingoState(privateState, code, s(viewer.id)) as unknown as Record<string, unknown> : {}
      }
      return {}
    })(),
    revision: n(rows[0]?.revision),
    expiresAt: n(rows[0]?.expires_at),
    players: rows.map((row) => ({ id: s(row.id), name: s(row.display_name), role: s(row.role) as GameNightRole, connected: !!n(row.connected) && Date.now() - n(row.last_seen_at) < 20_000, score: n(row.score), isLeader: s(row.id) === leaderId })),
    viewer: { id: s(viewer.id), role: s(viewer.role) as GameNightRole, isLeader: s(viewer.id) === leaderId },
  }
}

const GAME_IDS = new Set(['smack-attack', 'votebox', 'bingo'])
export async function gameNightCommand(codeInput: unknown, tokenInput: unknown, commandId: string, action: string, payload: Record<string, unknown> = {}) {
  const code = roomCode(codeInput)
  const tokenHash = requireCapability(tokenInput)
  if (!/^[\w-]{8,80}$/.test(commandId)) throw createError({ statusCode: 400, statusMessage: 'A unique command id is required.' })
  const c = await client()
  const tx = await c.transaction('write')
  const now = Date.now()
  try {
    const roomResult = await tx.execute({ sql: 'SELECT * FROM game_night_rooms WHERE code = ? AND expires_at > ?', args: [code, now] })
    const room = roomResult.rows[0]
    if (!room) throw createError({ statusCode: 404, statusMessage: 'That Game Night has expired or does not exist.' })
    const playerResult = await tx.execute({ sql: 'SELECT * FROM game_night_players WHERE room_code = ? AND capability_hash = ?', args: [code, tokenHash] })
    const actor = playerResult.rows[0]
    if (!actor) throw createError({ statusCode: 403, statusMessage: 'This device is not connected to that Game Night.' })
    const already = await tx.execute({ sql: 'SELECT result_json FROM game_night_commands WHERE room_code = ? AND command_id = ? AND actor_id = ?', args: [code, commandId, s(actor.id)] })
    if (already.rows[0]) { const result = json(already.rows[0]?.result_json, {}); await tx.commit(); return result }
    if (s(actor.role) !== 'player') throw createError({ statusCode: 403, statusMessage: 'TV displays cannot control a Game Night.' })
    if (s(room.selected_game) === 'votebox' && (action === 'answer' || action === 'submit-ratings')) {
      if (s(room.status) !== 'playing') throw createError({ statusCode: 409, statusMessage: 'VoteBox is not accepting player input.' })
      const game = json<VoteBoxGame | null>(room.game_state, null)
      if (!game || game.version !== 1 || game.mode !== 'votebox') throw createError({ statusCode: 409, statusMessage: 'VoteBox state is unavailable.' })
      const result = action === 'answer'
        ? reduceVoteBoxAnswer(game, s(actor.id), Number(payload.choice), now)
        : reduceVoteBoxRating(game, s(actor.id), (payload.ratings ?? {}) as Record<string, number>, now)
      if (!result.ok) throw createError({ statusCode: 409, statusMessage: 'That VoteBox response is invalid, late or already locked.' })
      await tx.execute({ sql: 'UPDATE game_night_rooms SET game_state = ?, revision = revision + 1, updated_at = ?, expires_at = ? WHERE code = ?', args: [JSON.stringify(result.game), now, now + ROOM_TTL_MS, code] })
      for (const [playerId, delta] of Object.entries(result.deltas)) await tx.execute({ sql: 'UPDATE game_night_players SET score = score + ? WHERE room_code = ? AND id = ?', args: [delta, code, playerId] })
      const response = { ok: true, action, revision: n(room.revision) + 1 }
      await tx.execute({ sql: 'INSERT INTO game_night_commands(room_code, command_id, actor_id, result_json, created_at) VALUES (?, ?, ?, ?, ?)', args: [code, commandId, s(actor.id), JSON.stringify(response), now] })
      await tx.commit()
      return response
    }
    if (s(room.selected_game) === 'bingo' && action === 'claim-bingo') {
      if (s(room.status) !== 'playing') throw createError({ statusCode: 409, statusMessage: 'Bingo is not accepting claims.' })
      const game = json<BingoGame | null>(room.game_state, null)
      if (!game || game.version !== 1 || game.mode !== 'bingo') throw createError({ statusCode: 409, statusMessage: 'Bingo state is unavailable.' })
      const result = reduceBingoClaim(game, s(actor.id), s(actor.display_name))
      if (!result.ok) throw createError({ statusCode: 409, statusMessage: 'No called line is complete on your card yet.' })
      await tx.execute({ sql: "UPDATE game_night_rooms SET status = 'results', game_state = ?, revision = revision + 1, updated_at = ?, expires_at = ? WHERE code = ?", args: [JSON.stringify(result.game), now, now + ROOM_TTL_MS, code] })
      for (const [playerId, delta] of Object.entries(result.deltas)) await tx.execute({ sql: 'UPDATE game_night_players SET score = score + ? WHERE room_code = ? AND id = ?', args: [delta, code, playerId] })
      const response = { ok: true, action, revision: n(room.revision) + 1 }
      await tx.execute({ sql: 'INSERT INTO game_night_commands(room_code, command_id, actor_id, result_json, created_at) VALUES (?, ?, ?, ?, ?)', args: [code, commandId, s(actor.id), JSON.stringify(response), now] })
      await tx.commit()
      return response
    }
    if (action === 'answer' || action === 'lay-smack') {
      if (s(room.status) !== 'playing' || s(room.selected_game) !== 'smack-attack') throw createError({ statusCode: 409, statusMessage: 'Trivia Takedown is not accepting player actions.' })
      const game = json<TtdGame | null>(room.game_state, null)
      if (!game || game.version !== 1) throw createError({ statusCode: 409, statusMessage: 'Trivia Takedown state is unavailable.' })
      const players = await tx.execute({ sql: "SELECT id, score FROM game_night_players WHERE room_code = ? AND role = 'player'", args: [code] })
      const currentIds = players.rows.map((row) => s(row.id))
      const playerIds = game.participants.filter((id) => currentIds.includes(id))
      const scores = Object.fromEntries(players.rows.map((row) => [s(row.id), n(row.score)]))
      const result = action === 'answer'
        ? reduceTtdAnswer(game, s(actor.id), Number(payload.choice), playerIds, scores, now)
        : reduceTtdSmack(game, s(actor.id), s(payload.playerId), playerIds, scores, now)
      if (!result.ok) throw createError({ statusCode: 409, statusMessage: action === 'answer' ? 'That answer is invalid, late or already locked.' : 'That smack is unavailable or already used.' })
      let nextGame = result.game
      let deltas = result.deltas
      if (action === 'answer' && nextGame.phase === 'question' && playerIds.every((id) => nextGame.answers[id])) {
        const revealed = settleTtd(nextGame, playerIds, scores, now)
        if (revealed.ok) { nextGame = revealed.game; deltas = revealed.deltas }
      }
      await tx.execute({ sql: 'UPDATE game_night_rooms SET game_state = ?, revision = revision + 1, updated_at = ?, expires_at = ? WHERE code = ?', args: [JSON.stringify(nextGame), now, now + ROOM_TTL_MS, code] })
      for (const [playerId, delta] of Object.entries(deltas)) {
        await tx.execute({ sql: 'UPDATE game_night_players SET score = score + ? WHERE room_code = ? AND id = ?', args: [delta, code, playerId] })
      }
      const response = { ok: true, action, revision: n(room.revision) + 1 }
      await tx.execute({ sql: 'INSERT INTO game_night_commands(room_code, command_id, actor_id, result_json, created_at) VALUES (?, ?, ?, ?, ?)', args: [code, commandId, s(actor.id), JSON.stringify(response), now] })
      await tx.commit()
      return response
    }
    if (s(actor.id) !== s(room.party_leader_id)) throw createError({ statusCode: 403, statusMessage: 'Only the Party Leader can do that.' })
    let changes: Record<string, string | number | null>
    switch (action) {
      case 'select-game': {
        const gameId = s(payload.gameId)
        if (!GAME_IDS.has(gameId)) throw createError({ statusCode: 400, statusMessage: 'Choose a supported game.' })
        if (s(room.status) !== 'lobby' && s(room.status) !== 'results') throw createError({ statusCode: 409, statusMessage: 'A game is already in progress.' })
        changes = { selected_game: gameId, status: 'lobby', game_state: '{}', revision: n(room.revision) + 1 }
        break
      }
      case 'start': {
        const gameId = s(room.selected_game)
        if (!GAME_IDS.has(gameId)) throw createError({ statusCode: 409, statusMessage: 'Choose a server-hosted game first.' })
        if (s(room.status) !== 'lobby' && s(room.status) !== 'results') throw createError({ statusCode: 409, statusMessage: 'A game is already in progress.' })
        const players = await tx.execute({ sql: "SELECT id FROM game_night_players WHERE room_code = ? AND role = 'player' AND last_seen_at > ? ORDER BY joined_at", args: [code, now - 20_000] })
        if (players.rows.length < 2) throw createError({ statusCode: 409, statusMessage: `${gameId} needs at least two players.` })
        const playerIds = players.rows.map((row) => s(row.id))
        const game = gameId === 'smack-attack'
          ? createTtdGame(randomUUID(), playerIds, now)
          : gameId === 'votebox'
            ? createVoteBoxGame(randomUUID(), playerIds, now)
            : createBingoGame(code, playerIds, now)
        await tx.execute({ sql: "UPDATE game_night_players SET score = 0 WHERE room_code = ? AND role = 'player'", args: [code] })
        changes = { status: 'playing', game_state: JSON.stringify(game), revision: n(room.revision) + 1 }
        break
      }
      case 'call-next': {
        if (s(room.selected_game) !== 'bingo' || s(room.status) !== 'playing') throw createError({ statusCode: 409, statusMessage: 'Bingo is not ready for another call.' })
        const game = json<BingoGame | null>(room.game_state, null)
        if (!game || game.version !== 1 || game.mode !== 'bingo') throw createError({ statusCode: 409, statusMessage: 'Bingo state is unavailable.' })
        const result = reduceBingoCall(game, s(actor.id), s(room.party_leader_id))
        if (!result.ok) throw createError({ statusCode: 409, statusMessage: 'Only the Party Leader can call the next item.' })
        changes = { status: result.game.phase === 'results' ? 'results' : 'playing', game_state: JSON.stringify(result.game), revision: n(room.revision) + 1 }
        break
      }
      case 'pause':
        if (s(room.status) !== 'playing') throw createError({ statusCode: 409, statusMessage: 'Only an active game can be paused.' })
        if (s(room.selected_game) === 'smack-attack') {
          const game = json<TtdGame | null>(room.game_state, null)
          if (game && game.phase !== 'finished') { game.pausedRemainingMs = Math.max(0, game.deadline - now); await tx.execute({ sql: 'UPDATE game_night_rooms SET game_state = ? WHERE code = ?', args: [JSON.stringify(game), code] }) }
        }
        if (s(room.selected_game) === 'votebox') {
          const game = json<VoteBoxGame | null>(room.game_state, null)
          if (game && game.phase !== 'finished') { game.pausedRemainingMs = Math.max(0, game.deadline - now); game.deadline = now; await tx.execute({ sql: 'UPDATE game_night_rooms SET game_state = ? WHERE code = ?', args: [JSON.stringify(game), code] }) }
        }
        changes = { status: 'paused', revision: n(room.revision) + 1 }
        break
      case 'resume':
        if (s(room.status) !== 'paused') throw createError({ statusCode: 409, statusMessage: 'This game is not paused.' })
        if (s(room.selected_game) === 'smack-attack') {
          const game = json<TtdGame | null>(room.game_state, null)
          if (game && game.phase !== 'finished') { game.deadline = now + (game.pausedRemainingMs ?? 0); delete game.pausedRemainingMs; await tx.execute({ sql: 'UPDATE game_night_rooms SET game_state = ? WHERE code = ?', args: [JSON.stringify(game), code] }) }
        }
        if (s(room.selected_game) === 'votebox') {
          const game = json<VoteBoxGame | null>(room.game_state, null)
          if (game && game.phase !== 'finished') { game.deadline = now + (game.pausedRemainingMs ?? 0); delete game.pausedRemainingMs; await tx.execute({ sql: 'UPDATE game_night_rooms SET game_state = ? WHERE code = ?', args: [JSON.stringify(game), code] }) }
        }
        changes = { status: 'playing', revision: n(room.revision) + 1 }
        break
      case 'return-to-lobby':
        await tx.execute({ sql: 'UPDATE game_night_players SET score = 0 WHERE room_code = ? AND role = \'player\'', args: [code] })
        changes = { status: 'lobby', selected_game: null, game_state: '{}', revision: n(room.revision) + 1 }
        break
      case 'end':
        changes = { status: 'ended', revision: n(room.revision) + 1 }
        break
      case 'transfer-leadership': {
        const next = await tx.execute({ sql: "SELECT id FROM game_night_players WHERE room_code = ? AND id = ? AND role = 'player'", args: [code, s(payload.playerId)] })
        if (!next.rows.length || s(payload.playerId) === s(actor.id)) throw createError({ statusCode: 400, statusMessage: 'Choose another participating player.' })
        changes = { partyLeaderId: s(payload.playerId), revision: n(room.revision) + 1 }
        break
      }
      case 'remove-player': {
        const target = s(payload.playerId)
        if (target === s(actor.id) || target === s(room.party_leader_id)) throw createError({ statusCode: 400, statusMessage: 'Choose another player.' })
        const removed = await tx.execute({ sql: "DELETE FROM game_night_players WHERE room_code = ? AND id = ? AND role = 'player'", args: [code, target] })
        if (!removed.rowsAffected) throw createError({ statusCode: 404, statusMessage: 'Player not found.' })
        changes = { removedPlayerId: target }
        break
      }
      default: throw createError({ statusCode: 400, statusMessage: 'Unsupported Game Night action.' })
    }
    const { partyLeaderId, removedPlayerId, ...roomChanges } = changes
    const assignments = Object.keys(roomChanges).map((key) => `${key} = ?`).join(', ')
    if (assignments || partyLeaderId) {
      const set = [...Object.keys(roomChanges), ...(partyLeaderId ? ['party_leader_id'] : [])]
      const values = [...Object.values(roomChanges), ...(partyLeaderId ? [partyLeaderId] : [])]
      const sqlAssignments = set.map((key) => `${key} = ?`).join(', ')
      await tx.execute({ sql: `UPDATE game_night_rooms SET ${sqlAssignments}, updated_at = ?, expires_at = ? WHERE code = ?`, args: [...values, now, now + ROOM_TTL_MS, code] })
    } else {
      await tx.execute({ sql: 'UPDATE game_night_rooms SET revision = revision + 1, updated_at = ?, expires_at = ? WHERE code = ?', args: [now, now + ROOM_TTL_MS, code] })
    }
    const result = { ok: true, action, revision: n(room.revision) + 1, ...(partyLeaderId ? { partyLeaderId } : {}), ...(removedPlayerId ? { removedPlayerId } : {}) }
    await tx.execute({ sql: 'INSERT INTO game_night_commands(room_code, command_id, actor_id, result_json, created_at) VALUES (?, ?, ?, ?, ?)', args: [code, commandId, s(actor.id), JSON.stringify(result), now] })
    await tx.commit()
    return result
  } catch (error) {
    await tx.rollback()
    throw error
  }
}

export async function heartbeatGameNight(codeInput: unknown, tokenInput: unknown) {
  const code = roomCode(codeInput)
  const tokenHash = requireCapability(tokenInput)
  const c = await client()
  const now = Date.now()
  const tx = await c.transaction('write')
  try {
    const actor = await tx.execute({ sql: 'SELECT id, role FROM game_night_players WHERE room_code = ? AND capability_hash = ?', args: [code, tokenHash] })
    if (!actor.rows.length) throw createError({ statusCode: 403, statusMessage: 'This device is not connected to that Game Night.' })
    await tx.execute({ sql: 'UPDATE game_night_players SET connected = 1, last_seen_at = ? WHERE id = ?', args: [now, s(actor.rows[0]?.id)] })
    const room = await tx.execute({ sql: 'SELECT party_leader_id FROM game_night_rooms WHERE code = ? AND expires_at > ?', args: [code, now] })
    if (!room.rows.length) throw createError({ statusCode: 404, statusMessage: 'That Game Night has expired.' })
    const leader = s(room.rows[0]?.party_leader_id)
    if (s(actor.rows[0]?.id) === leader) {
      await tx.execute({ sql: 'UPDATE game_night_rooms SET updated_at = ?, expires_at = ? WHERE code = ?', args: [now, now + ROOM_TTL_MS, code] })
      await tx.commit()
      return { ok: true }
    }
    const leaderState = await tx.execute({ sql: 'SELECT id, last_seen_at FROM game_night_players WHERE room_code = ? AND id = ?', args: [code, leader] })
    if (leaderState.rows[0] && now - n(leaderState.rows[0].last_seen_at) > DISCONNECT_GRACE_MS) {
      const next = await tx.execute({ sql: "SELECT id FROM game_night_players WHERE room_code = ? AND role = 'player' AND connected = 1 AND last_seen_at > ? ORDER BY joined_at LIMIT 1", args: [code, now - 20_000] })
      if (next.rows[0]) await tx.execute({ sql: 'UPDATE game_night_rooms SET party_leader_id = ?, revision = revision + 1, updated_at = ? WHERE code = ?', args: [s(next.rows[0].id), now, code] })
    }
    await tx.execute({ sql: 'UPDATE game_night_rooms SET updated_at = ?, expires_at = ? WHERE code = ?', args: [now, now + ROOM_TTL_MS, code] })
    await tx.commit()
    return { ok: true }
  } catch (error) {
    await tx.rollback()
    throw error
  }
}

/** Permanently leave this room. A browser closing only misses heartbeats and
 * does not call this route, so short disconnects keep their seat and leader. */
export async function leaveGameNight(codeInput: unknown, tokenInput: unknown) {
  const code = roomCode(codeInput)
  const tokenHash = requireCapability(tokenInput)
  const c = await client()
  const now = Date.now()
  const tx = await c.transaction('write')
  try {
    const roomResult = await tx.execute({ sql: 'SELECT party_leader_id, expires_at FROM game_night_rooms WHERE code = ?', args: [code] })
    const room = roomResult.rows[0]
    if (!room || n(room.expires_at) <= now) throw createError({ statusCode: 404, statusMessage: 'That Game Night has expired.' })
    const actorResult = await tx.execute({ sql: 'SELECT id FROM game_night_players WHERE room_code = ? AND capability_hash = ?', args: [code, tokenHash] })
    const actor = actorResult.rows[0]
    if (!actor) throw createError({ statusCode: 403, statusMessage: 'This device is not connected to that Game Night.' })
    const actorId = s(actor.id)
    const wasLeader = actorId === s(room.party_leader_id)
    let leaderTransferred = false
    await tx.execute({ sql: 'DELETE FROM game_night_players WHERE room_code = ? AND id = ?', args: [code, actorId] })

    if (wasLeader) {
      const next = await tx.execute({
        sql: "SELECT id FROM game_night_players WHERE room_code = ? AND role = 'player' ORDER BY CASE WHEN connected = 1 AND last_seen_at > ? THEN 0 ELSE 1 END, joined_at LIMIT 1",
        args: [code, now - 20_000],
      })
      if (next.rows[0]) {
        await tx.execute({ sql: 'UPDATE game_night_rooms SET party_leader_id = ?, revision = revision + 1, updated_at = ?, expires_at = ? WHERE code = ?', args: [s(next.rows[0].id), now, now + ROOM_TTL_MS, code] })
        leaderTransferred = true
      } else {
        await tx.execute({ sql: "UPDATE game_night_rooms SET status = 'ended', revision = revision + 1, updated_at = ?, expires_at = ? WHERE code = ?", args: [now, now + ROOM_TTL_MS, code] })
      }
    } else {
      await tx.execute({ sql: 'UPDATE game_night_rooms SET revision = revision + 1, updated_at = ?, expires_at = ? WHERE code = ?', args: [now, now + ROOM_TTL_MS, code] })
    }
    await tx.commit()
    return { ok: true, leaderTransferred }
  } catch (error) {
    await tx.rollback()
    throw error
  }
}
