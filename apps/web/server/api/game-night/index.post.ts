import { createGameNight } from '../../utils/gameNight'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ name?: string }>(event)
  return createGameNight(String(body?.name ?? ''))
})
