import { requireAdmin } from '../../../utils/admin'
import { updateMackReview } from '../../../utils/mack-content-review'

export default defineEventHandler(async (event) => {
  if (!import.meta.dev) await requireAdmin(event)
  const body = await readBody(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return { record: await updateMackReview(body) }
})
