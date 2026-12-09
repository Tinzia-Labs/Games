import type { OpeningMode } from './OpeningSequence.vue'

export type ReplayMemory = {
  questions: string[]
  mackBacks: string[]
  commercials: string[]
  openings: Exclude<OpeningMode, 'random'>[]
}

const emptyMemory = (): ReplayMemory => ({ questions: [], mackBacks: [], commercials: [], openings: [] })
const key = (scope: string) => `mack-replay-memory-v1:${scope}`

export function readReplayMemory(scope: string): ReplayMemory {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key(scope)) ?? 'null')
    if (!parsed || typeof parsed !== 'object') return emptyMemory()
    const value = parsed as Partial<ReplayMemory>
    return {
      questions: Array.isArray(value.questions) ? value.questions.filter((id): id is string => typeof id === 'string') : [],
      mackBacks: Array.isArray(value.mackBacks) ? value.mackBacks.filter((id): id is string => typeof id === 'string') : [],
      commercials: Array.isArray(value.commercials) ? value.commercials.filter((id): id is string => typeof id === 'string') : [],
      openings: Array.isArray(value.openings) ? value.openings.filter((mode): mode is Exclude<OpeningMode, 'random'> => mode === 'loading' || mode === 'survey') : [],
    }
  } catch { return emptyMemory() }
}

export function writeReplayMemory(scope: string, memory: ReplayMemory): void {
  try { localStorage.setItem(key(scope), JSON.stringify(memory)) } catch { /* Episode variety still works for the current run. */ }
}

export function rememberEpisode(scope: string, previous: ReplayMemory, next: {
  questions?: string[]
  mackBacks?: string[]
  commercials?: string[]
  opening?: Exclude<OpeningMode, 'random'>
}): ReplayMemory {
  const updated: ReplayMemory = {
    questions: [...new Set([...previous.questions, ...(next.questions ?? [])])].slice(-24),
    mackBacks: [...new Set([...previous.mackBacks, ...(next.mackBacks ?? [])])].slice(-8),
    commercials: [...new Set([...previous.commercials, ...(next.commercials ?? [])])].slice(-4),
    openings: [...previous.openings, ...(next.opening ? [next.opening] : [])].slice(-2),
  }
  writeReplayMemory(scope, updated)
  return updated
}

export function pickFresh<T extends { id: string }>(items: readonly T[], recent: readonly string[]): T {
  const unseen = items.filter((item) => !recent.includes(item.id))
  const pool = unseen.length ? unseen : items
  return pool[Math.floor(Math.random() * pool.length)] ?? items[0]!
}

export function pickOpening(recent: readonly Exclude<OpeningMode, 'random'>[]): Exclude<OpeningMode, 'random'> {
  const unseen = (['loading', 'survey'] as const).filter((mode) => !recent.includes(mode))
  const fallback = (['loading', 'survey'] as const).filter((mode) => mode !== recent[recent.length - 1])
  const pool = unseen.length ? unseen : fallback.length ? fallback : ['loading', 'survey'] as const
  return pool[Math.floor(Math.random() * pool.length)]!
}

export function readEpisodeMemory(scope: string, episodeId: string): ReplayMemory | undefined {
  try {
    const raw = sessionStorage.getItem(`${key(scope)}:episode:${episodeId}`)
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? parsed as ReplayMemory : undefined
  } catch { return undefined }
}

export function saveEpisodeMemory(scope: string, episodeId: string, memory: ReplayMemory): void {
  try { sessionStorage.setItem(`${key(scope)}:episode:${episodeId}`, JSON.stringify(memory)) } catch { /* The room state still recovers without an exclusion snapshot. */ }
}
