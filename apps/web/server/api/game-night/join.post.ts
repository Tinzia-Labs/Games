import { joinGameNight } from '../../utils/gameNight'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ code?: string; name?: string; role?: string }>(event)
  const role = body?.role === 'display' ? 'display' : 'player'
  return joinGameNight(body?.code, String(body?.name ?? ''), role)
})
