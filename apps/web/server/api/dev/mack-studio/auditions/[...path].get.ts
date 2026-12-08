import { readFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { requireAdmin } from '../../../../utils/admin'

const auditionRoot = resolve(process.cwd(), '.data/mack-auditions')

export default defineEventHandler(async (event) => {
  if (!import.meta.dev) await requireAdmin(event)

  const filename = getRouterParam(event, 'path') ?? ''
  if (!/^[a-zA-Z0-9._-]+$/.test(filename) || !/\.(wav|json)$/.test(filename)) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }

  const filepath = resolve(auditionRoot, filename)
  if (!filepath.startsWith(`${auditionRoot}${sep}`)) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }

  try {
    const contents = await readFile(filepath)
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    setResponseHeader(event, 'Content-Type', filename.endsWith('.json') ? 'application/json; charset=utf-8' : 'audio/wav')
    return contents
  } catch {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
})
