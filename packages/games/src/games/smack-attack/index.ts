import { defineGame } from '@doot-games/sdk'
import { cellarBlock } from '../../blocks/cellar/block'
import MackAttackHost from './Host.vue'
import MackAttackPlayer from './Player.vue'
import { MACKBACK_BANK, QUESTION_BANK, VERIFIED_MACKBACK_BANK, VERIFIED_STARTER_BANK } from './questions'

function fromJson<T>(value: unknown): T | undefined {
  if (typeof value !== 'string') return value as T | undefined
  try { return JSON.parse(value) as T } catch { return undefined }
}

const toRow = (q: (typeof QUESTION_BANK)[number]) => ({
  category: q.category,
  difficulty: q.difficulty,
  question: q.prompt,
  options: q.choices.join('|'),
  correct: q.correct,
  explanation: q.explanation,
})
const DEFAULT_ROWS = VERIFIED_STARTER_BANK.map(toRow)
const DEFAULT_CELLAR_QUESTIONS = VERIFIED_STARTER_BANK.map((q) => ({ cat: q.category, q: q.prompt, a: q.choices, c: q.correct, id: q.id, difficulty: q.difficulty, intro: q.intro, explanation: q.explanation }))

export const smackAttack = defineGame({
  manifest: {
    id: 'smack-attack',
    name: 'Trivia Takedown',
    version: '1.0.0',
    description: 'Trivia with an attitude. Mack has questions, a cartoon hand, and no inside voice.',
    author: 'Tinzia Labs',
    capabilities: ['timer', 'music'],
    hostingModes: ['automated'],
    minPlayers: 2,
    maxPlayers: 30,
    flagship: true,
  },
  blocks: [cellarBlock],
  components: { Host: MackAttackHost, Player: MackAttackPlayer },
  defaultConfig: {
    title: 'Trivia Takedown',
    rounds: [{ block: 'cellar', content: { qPerGame: 10, answerTime: 20, questions: DEFAULT_CELLAR_QUESTIONS.slice(0, 10), finalCats: [] } }],
  },
  contentPool: {
    defaultRows: DEFAULT_ROWS,
    deckKind: 'quiz',
    fromRow: (row) => {
      const opts = String(row.options ?? '').split('|').map((x) => x.trim()).filter(Boolean)
      const correct = Number(row.correct)
      if (!row.question || opts.length !== 4 || !Number.isInteger(correct) || correct < 0 || correct > 3) return null
      return { category: String(row.category ?? 'CREATOR DECK'), difficulty: String(row.difficulty ?? 'medium'), question: String(row.question), options: opts.join('|'), correct, explanation: String(row.explanation ?? 'A custom deck supplied this answer.') }
    },
    answerColumns: ['correct'],
    requires: [['question', 'prompt'], ['options', 'choices'], ['correct', 'answer']],
  },
  buildConfig: (_seed, opts) => {
    const rows = opts?.rows?.length ? opts.rows : DEFAULT_ROWS
    const questions = rows.map((row, i) => {
      const choices = String(row.options ?? '').split('|').map((x) => x.trim()).filter(Boolean)
      const correct = Number(row.correct)
      if (!row.question || choices.length !== 4 || !Number.isInteger(correct) || correct < 0 || correct > 3) return null
      const difficulty = ['easy', 'medium', 'hard'].includes(String(row.difficulty)) ? String(row.difficulty) : 'medium'
      const metadata = row as Record<string, string | number>
      const hasExtended = ['title', 'language', 'pointValue', 'audio', 'animationCue', 'provenance', 'license', 'verificationStatus', 'answerCommentary'].some((key) => metadata[key] !== undefined)
      return {
        cat: String(row.category ?? 'CREATOR DECK'),
        q: String(row.question),
        a: choices,
        c: correct,
        id: `deck-${i + 1}`,
        difficulty,
        intro: 'Mack borrowed this one from a creator deck. He promises to return it.',
        explanation: String(row.explanation ?? 'The attached question deck supplied the answer.'),
        ...(hasExtended ? {
          title: String(metadata.title ?? row.question),
          language: String(metadata.language ?? 'en'),
          pointValue: Number(metadata.pointValue ?? 1000),
          audio: fromJson<(typeof QUESTION_BANK)[number]['audio']>(metadata.audio),
          animationCue: String(metadata.animationCue ?? 'question'),
          provenance: fromJson<(typeof QUESTION_BANK)[number]['provenance']>(metadata.provenance),
          license: String(metadata.license ?? 'User-provided content; rights confirmed by pack author'),
          verificationStatus: metadata.verificationStatus === 'verified' || metadata.verificationStatus === 'reviewed' ? metadata.verificationStatus : 'unverified',
          answerCommentary: fromJson<(typeof QUESTION_BANK)[number]['answerCommentary']>(metadata.answerCommentary),
        } : {}),
      }
    }).filter((q): q is NonNullable<typeof q> => q !== null)
    return {
      title: 'Trivia Takedown',
      rounds: [{ block: 'cellar', content: { qPerGame: Math.min(opts?.rounds ?? 10, Math.max(1, questions.length)), answerTime: 20, questions: questions.length ? questions : DEFAULT_CELLAR_QUESTIONS, finalCats: [] } }],
    }
  },
  roundOptions: { min: 5, max: 10, default: 10, label: 'Regular questions' },
})

export const smackAttackQuestionCount = QUESTION_BANK.length
export const smackAttackBonusCount = MACKBACK_BANK.length
export const smackAttackVerifiedStarterCount = VERIFIED_STARTER_BANK.length
export const smackAttackVerifiedMackBackCount = VERIFIED_MACKBACK_BANK.length
