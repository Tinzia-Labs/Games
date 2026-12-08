import { requireAdmin } from '../utils/admin'

export default defineEventHandler(async (event) => {
  if (import.meta.dev) return

  const path = event.path
  if (path === '/mack-studio' || path.startsWith('/mack-studio/')) {
    await requireAdmin(event)
  }
})
