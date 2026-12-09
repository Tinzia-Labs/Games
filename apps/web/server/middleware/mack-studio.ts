import { requireAdmin } from '../utils/admin'

export default defineEventHandler(async (event) => {
  if (import.meta.dev) return

  const path = event.path
  if (path === '/dev/mack-studio' || path.startsWith('/dev/mack-studio/')) {
    await requireAdmin(event)
  }
})
