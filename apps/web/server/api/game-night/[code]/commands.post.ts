import { gameNightCommand } from '../../../utils/gameNight'

export default defineEventHandler(async (event) => {
  const code = getRouterParam(event, 'code')
  const token = getHeader(event, 'authorization')?.replace(/^Bearer\s+/i, '')
  const body = await readBody<{ id?: string; action?: string; payload?: Record<string, unknown> }>(event)
  return gameNightCommand(code, token, String(body?.id ?? ''), String(body?.action ?? ''), body?.payload ?? {})
})
