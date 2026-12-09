import { eq } from 'drizzle-orm'
import { appMeta, useDb } from './db'

export type MackReviewKind = 'classic' | 'mackback' | 'madness' | 'dialogue'
export type MackReviewStatus = 'pending' | 'approved' | 'rejected'
export type MackReviewAction = 'save' | 'approve' | 'reject' | 'verify' | 'disable' | 'enable' | 'reset'
export type MackReviewRecord = {
  kind: MackReviewKind
  id: string
  status: MackReviewStatus
  disabled: boolean
  patch: Record<string, unknown>
  updatedAt: number
}
export type MackReviewMap = Record<string, MackReviewRecord>

const REVIEW_KEY = 'mack_content_review_v1'
const KINDS = new Set<MackReviewKind>(['classic', 'mackback', 'madness', 'dialogue'])

export const reviewKey = (kind: MackReviewKind, id: string) => `${kind}:${id}`

export async function readMackReview(): Promise<MackReviewMap> {
  const db = await useDb()
  const rows = await db.select({ value: appMeta.value }).from(appMeta).where(eq(appMeta.key, REVIEW_KEY)).limit(1)
  try {
    const value: unknown = JSON.parse(rows[0]?.value ?? '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value as MackReviewMap : {}
  } catch { return {} }
}

export async function writeMackReview(map: MackReviewMap): Promise<void> {
  const db = await useDb()
  await db.insert(appMeta).values({ key: REVIEW_KEY, value: JSON.stringify(map), updatedAt: Date.now() })
    .onConflictDoUpdate({ target: appMeta.key, set: { value: JSON.stringify(map), updatedAt: Date.now() } })
}

function cleanText(value: unknown, max = 2000): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  if (!text || text.length > max) return undefined
  return text
}

function cleanPatch(kind: MackReviewKind, value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw createError({ statusCode: 400, statusMessage: 'A content edit is required.' })
  const input = value as Record<string, unknown>
  const fields = kind === 'dialogue'
    ? ['text']
    : kind === 'madness'
      ? ['category', 'item', 'trueLabel', 'falseLabel', 'answer', 'explanation', 'provenance']
      : ['category', 'difficulty', 'title', 'intro', 'prompt', 'choices', 'correct', 'explanation', 'provenance', 'license']
  const patch: Record<string, unknown> = {}
  for (const field of fields) {
    const entry = input[field]
    if (entry === undefined) continue
    if (field === 'choices') {
      if (!Array.isArray(entry) || entry.length !== 4 || entry.some((part) => typeof part !== 'string' || !part.trim() || part.length > 180)) {
        throw createError({ statusCode: 400, statusMessage: 'Questions need exactly four non-empty answer choices.' })
      }
      patch.choices = entry.map((part) => (part as string).trim())
    } else if (field === 'correct') {
      if (!Number.isInteger(entry) || (entry as number) < 0 || (entry as number) > 3) throw createError({ statusCode: 400, statusMessage: 'Correct answer must be A, B, C, or D.' })
      patch.correct = entry
    } else if (field === 'answer' && kind === 'madness') {
      if (typeof entry !== 'boolean') throw createError({ statusCode: 400, statusMessage: 'Mack Madness answer must be true or false.' })
      patch.answer = entry
    } else if (field === 'difficulty') {
      if (!['easy', 'medium', 'hard'].includes(String(entry))) throw createError({ statusCode: 400, statusMessage: 'Choose easy, medium, or hard.' })
      patch.difficulty = entry
    } else if (field === 'provenance') {
      if (!Array.isArray(entry) || entry.length > 8) throw createError({ statusCode: 400, statusMessage: 'Add up to eight source URLs.' })
      patch.provenance = entry.map((source) => {
        if (!source || typeof source !== 'object') throw createError({ statusCode: 400, statusMessage: 'Each source needs a URL.' })
        const row = source as Record<string, unknown>
        const url = cleanText(row.url, 1000)
        try { if (!url || !['http:', 'https:'].includes(new URL(url).protocol)) throw new Error('invalid') }
        catch { throw createError({ statusCode: 400, statusMessage: 'Sources must use an http or https URL.' }) }
        return { url, note: cleanText(row.note, 500) ?? '' }
      })
    } else {
      const max = field === 'explanation' ? 1400 : field === 'license' ? 500 : field === 'prompt' ? 500 : 300
      const text = (field === 'title' || field === 'intro' || field === 'license') && typeof entry === 'string'
        ? entry.trim().slice(0, max)
        : cleanText(entry, max)
      if (!text) throw createError({ statusCode: 400, statusMessage: `${field} cannot be blank or longer than allowed.` })
      patch[field] = text
    }
  }
  if (Object.keys(patch).length === 0) throw createError({ statusCode: 400, statusMessage: 'No editable fields were supplied.' })
  return patch
}

export async function updateMackReview(input: unknown): Promise<MackReviewRecord> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw createError({ statusCode: 400, statusMessage: 'Invalid content review request.' })
  const body = input as Record<string, unknown>
  const kind = body.kind as MackReviewKind
  const id = cleanText(body.id, 120)
  const action = body.action as MackReviewAction
  if (!KINDS.has(kind) || !id || !/^[a-z0-9][a-z0-9._-]*$/i.test(id) || !['save', 'approve', 'reject', 'verify', 'disable', 'enable', 'reset'].includes(action)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid review item or action.' })
  }
  const map = await readMackReview()
  const key = reviewKey(kind, id)
  if (action === 'reset') { delete map[key]; await writeMackReview(map); return { kind, id, status: 'pending', disabled: false, patch: {}, updatedAt: Date.now() } }
  const prior = map[key] ?? { kind, id, status: 'pending' as const, disabled: false, patch: {}, updatedAt: Date.now() }
  const next: MackReviewRecord = { ...prior, patch: { ...prior.patch }, updatedAt: Date.now() }
  if (action === 'save') {
    const patch = cleanPatch(kind, body.patch)
    next.patch = { ...next.patch, ...patch }
    next.status = 'pending'
    if (kind !== 'dialogue' && ['prompt', 'choices', 'correct', 'item', 'trueLabel', 'falseLabel', 'answer'].some((field) => field in patch)) next.patch.verificationStatus = 'unverified'
  } else if (action === 'approve') {
    next.status = 'approved'
  } else if (action === 'reject') {
    next.status = 'rejected'
  } else if (action === 'disable') {
    next.disabled = true
  } else if (action === 'enable') {
    next.disabled = false
  } else if (action === 'verify') {
    if (kind === 'dialogue' || !Array.isArray(next.patch.provenance) || next.patch.provenance.length === 0) {
      throw createError({ statusCode: 400, statusMessage: 'Add at least one source URL before verifying a question.' })
    }
    next.patch.verificationStatus = 'verified'
  }
  next.updatedAt = Date.now()
  map[key] = next
  await writeMackReview(map)
  return next
}

/** Public games receive only approved, verified source-backed edits and disabled IDs. */
export async function readPublishedMackReview() {
  const all = await readMackReview()
  const questionOverrides: Record<string, Record<string, unknown>> = {}
  const disabledQuestions: string[] = []
  const dialogueOverrides: Record<string, string> = {}
  const disabledDialogue: string[] = []
  for (const item of Object.values(all)) {
    if (item.kind === 'dialogue') {
      if (item.disabled || item.status === 'rejected') disabledDialogue.push(item.id)
      else if (item.status === 'approved' && typeof item.patch.text === 'string') dialogueOverrides[item.id] = item.patch.text
    } else {
      if (item.disabled || item.status === 'rejected') disabledQuestions.push(`${item.kind}:${item.id}`)
      else if (item.status === 'approved' && item.patch.verificationStatus === 'verified') questionOverrides[`${item.kind}:${item.id}`] = item.patch
    }
  }
  return { questionOverrides, disabledQuestions, dialogueOverrides, disabledDialogue }
}
