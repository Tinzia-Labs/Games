import type { PublicQuestion, Question } from './logic'

export type ShowPhase = 'opening' | 'question' | 'reveal' | 'commercial' | 'mackback' | 'finale' | 'winner'
export type ShowQuestion = PublicQuestion & { turnId: string; index: number; regularIndex: number; total: number; points: number; deadline: number; bonus: boolean }
export type MackShow = {
  phase: ShowPhase
  hostState: 'classic' | 'retro' | 'finale'
  caption: string
  openingMode?: 'loading' | 'survey'
  dialogue?: Array<{ id: string; assetId: string; text: string }>
  question?: ShowQuestion
  answer?: number
  explanation?: string
  resultLine?: string
  scores: Array<{ id: string; name: string; score: number }>
  charges: Record<string, number>
  locked?: string[]
  attack?: { attacker: string; attackerName: string; target: string; targetName: string; deadline: number; resolved?: boolean; saved?: boolean }
  finale?: { index: number; duration: number; deadline: number; rule: string; item: string; left: string; right: string; correct?: number; value: number; final: boolean; reveal?: boolean; answers?: number; choices?: Record<string, number> }
  winner?: { id: string; name: string; score: number }
  commercial?: { brand: string; tagline: string; copy: string; visual?: string; scene?: string; beat?: number; assetId?: string; jingle?: string }
  settings?: { questionCount: number; difficulty: string; categories?: string[]; bonusFrequency: string; timerSeconds: number; charges: number; finaleDuration: number; humor: string; narration: boolean; scoring: string }
}

export type AnswerInput = { choice: number; elapsedMs: number }
export type MackQuestion = Question
