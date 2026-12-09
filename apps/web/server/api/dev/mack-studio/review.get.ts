import { requireAdmin } from '../../../utils/admin'
import { readMackReview } from '../../../utils/mack-content-review'

export default defineEventHandler(async (event) => {
  if (!import.meta.dev) await requireAdmin(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return { records: await readMackReview() }
})
