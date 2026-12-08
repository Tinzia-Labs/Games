import { gameNightSnapshot } from '../../utils/gameNight'

export default defineEventHandler((event) => {
  const code = getRouterParam(event, 'code')
  const token = getHeader(event, 'authorization')?.replace(/^Bearer\s+/i, '')
  return gameNightSnapshot(code, token)
})
