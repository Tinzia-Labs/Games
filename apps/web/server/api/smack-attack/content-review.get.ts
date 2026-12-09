import { readPublishedMackReview } from '../../utils/mack-content-review'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return readPublishedMackReview()
})
