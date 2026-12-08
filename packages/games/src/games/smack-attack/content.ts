import type { Difficulty, Question } from './logic'

export type QuestionPack = {
  format: 'smack-attack-question-pack'
  version: 1
  title: string
  license: string
  rightsConfirmed: boolean
  questions: unknown[]
}

export type PackImport = { questions: Question[]; errors: string[]; duplicates: string[] }

/** Validate user-owned packs before they enter the playable content library. */
export function importQuestionPack(value: unknown, existingIds: Iterable<string> = []): PackImport {
  const errors: string[] = []
  const duplicates: string[] = []
  const questions: Question[] = []
  if (!value || typeof value !== 'object') return { questions, errors: ['Pack must be a JSON object.'], duplicates }
  const pack = value as Partial<QuestionPack>
  if (pack.format !== 'smack-attack-question-pack' || pack.version !== 1) errors.push('Unsupported pack format or version.')
  if (!pack.title?.trim()) errors.push('Pack title is required.')
  if (!pack.license?.trim()) errors.push('A content license is required.')
  if (pack.rightsConfirmed !== true) errors.push('Confirm you have the rights to use and redistribute this pack.')
  if (!Array.isArray(pack.questions)) errors.push('Pack questions must be an array.')
  if (errors.length) return { questions, errors, duplicates }
  const ids = new Set(existingIds)
  const normalized = new Set<string>()
  const prompts = new Set<string>()
  for (const [i, raw] of pack.questions!.entries()) {
    const row = raw as Partial<Question> | null
    const prefix = `Question ${i + 1}`
    if (!row || typeof row !== 'object') { errors.push(`${prefix}: expected an object.`); continue }
    if (!row.id?.trim()) { errors.push(`${prefix}: id is required.`); continue }
    if (ids.has(row.id) || normalized.has(row.id)) { duplicates.push(row.id); continue }
    const choices = row.choices
    if (!row.category?.trim() || !row.prompt?.trim() || !row.intro?.trim() || !row.explanation?.trim()) { errors.push(`${prefix}: category, intro, prompt and explanation are required.`); continue }
    if (!Array.isArray(choices) || choices.length !== 4 || choices.some((choice) => typeof choice !== 'string' || !choice.trim())) { errors.push(`${prefix}: exactly four non-empty answer choices are required.`); continue }
    if (!Number.isInteger(row.correct) || row.correct! < 0 || row.correct! > 3) { errors.push(`${prefix}: correct must be an answer index from 0 to 3.`); continue }
    if (!['easy', 'medium', 'hard'].includes(row.difficulty ?? '')) { errors.push(`${prefix}: difficulty must be easy, medium or hard.`); continue }
    if (!row.license?.trim()) { errors.push(`${prefix}: item license is required.`); continue }
    if (!Array.isArray(row.provenance) || row.provenance.length === 0 || row.provenance.some((source) => !source || typeof source.url !== 'string' || !source.url.trim())) { errors.push(`${prefix}: at least one source URL is required.`); continue }
    const promptKey = row.prompt.trim().toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    if (prompts.has(promptKey)) { duplicates.push(row.id); continue }
    normalized.add(row.id)
    prompts.add(promptKey)
    // An imported claim of "verified" is not a substitute for this app's editorial check.
    questions.push({ ...row, language: row.language ?? 'en', title: row.title ?? row.prompt, pointValue: row.pointValue ?? 1000, animationCue: row.animationCue ?? 'question', verificationStatus: 'unverified' } as Question)
  }
  return { questions, errors, duplicates }
}

export function asGameQuestion(input: Omit<Question, 'difficulty'> & { difficulty: Difficulty }): Question {
  return { ...input, language: input.language ?? 'en', title: input.title ?? input.prompt, license: input.license ?? 'Tinzia Labs original; all rights reserved', provenance: input.provenance ?? [], verificationStatus: input.verificationStatus ?? 'unverified', pointValue: input.pointValue ?? 1000, animationCue: input.animationCue ?? 'question' }
}
