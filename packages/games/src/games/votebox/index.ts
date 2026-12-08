/**
 * VoteBox, the composite, now genuinely built from blocks: alternating Guess
 * and Rate rounds. It composes the guess and rate blocks; it does not own any
 * views or scoring of its own.
 */
import { defineGame } from '@doot-games/sdk'
import { guessBlock } from '../../blocks/guess/block'
import { rateBlock } from '../../blocks/rate/block'
import type { RoundInstance } from '@doot-games/sdk'

const categories = [
  { id: 'art', label: 'Art Style' },
  { id: 'pose', label: 'Pose' },
  { id: 'pref', label: 'Personal Preference' },
]

function deck(): RoundInstance[] {
  const rounds: RoundInstance[] = []
  const prompts = [
    { subject: 'Office folklore', prompt: 'Which desk item is most likely to start an office feud?', options: ['A mysteriously warm stapler', 'The last working marker', 'A mug in the sink since Tuesday', 'The chair that squeaks during silence'], correct: 2 },
    { subject: 'Snack emergency', prompt: 'The meeting runs long. Which snack vanishes first?', options: ['The emergency chocolate', 'Plain rice cakes', 'Someone’s labeled yogurt', 'The decorative bowl of mints'], correct: 0 },
    { subject: 'The group chat', prompt: 'Who sends “quick question” and then disappears for three hours?', options: ['The project manager', 'The person with 47 unread messages', 'The one who started the chat', 'Everybody, eventually'], correct: 3 },
  ]
  for (const { subject, prompt, options, correct } of prompts) {
    rounds.push({
      block: 'guess',
      content: {
        subject,
        prompt,
        image: '',
        timer: 20,
        options: options.map((label) => ({ label })),
        correct,
      },
    })
    rounds.push({
      block: 'rate',
      content: {
        subject,
        prompt: `Rate ${subject}`,
        image: '',
        timer: null,
        categories,
        scale: { kind: 'numeric', min: 1, max: 10, step: 1 },
      },
    })
  }
  return rounds
}

export const voteBox = defineGame({
  manifest: {
    id: 'votebox',
    name: 'VoteBox',
    version: '0.2.0',
    description: 'Guess characters and rate them, the party classic, composed from Guess + Rate.',
    author: 'Doot',
    capabilities: ['timer', 'images'],
    hostingModes: ['automated'],
    minPlayers: 1,
  },
  blocks: [guessBlock, rateBlock],
  defaultConfig: { title: 'Character Night', rounds: deck() },
})
