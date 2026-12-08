import { heartbeatGameNight } from '../../../utils/gameNight'

export default defineEventHandler(async (event) => {
  const code = getRouterParam(event, 'code')
  const token = getHeader(event, 'authorization')?.replace(/^Bearer\s+/i, '')
  return heartbeatGameNight(code, token)
})
