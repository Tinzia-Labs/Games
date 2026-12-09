import type { MackSound } from './audio'

export type FictionalCommercial = {
  id: string
  brand: string
  tagline: string
  copy: string
  jingle: Extract<MackSound, `jingle-${string}`>
}

export const RANDOMIZED_MACK_LINES = [
  'That answer was so confident it nearly became correct.',
  'The scoreboard has reviewed your performance and requested a second opinion.',
  'You had four choices and still found the fifth one: panic.',
  'Somewhere, a trivia book just closed itself.',
  'A bold guess. Wrong, but bold has excellent posture.',
  'Your confidence is doing numbers. The score is doing different numbers.',
  'Mack has seen worse answers. He refuses to say where.',
  'The correct answer was right there, waving both arms.',
  'Well played. Mack is smiling because the camera is on.',
  'Five seconds left. Plenty of time to doubt yourself professionally.',
  'A strategic pause, or the loading wheel in your brain? We may never know.',
  'The room is divided. Mostly between people who read the question and people who did not.',
  'You have unlocked a new achievement: making that look intentional.',
  'The points are moving. Please keep hands and unsolicited opinions inside the room.',
  'MackBack! Your memory is about to meet a very specific year.',
  'We are back from commercial. The snack drawer remains emotionally unavailable.',
  'That comeback was almost graceful. We will edit around the almost.',
  'Mack Madness: the part where your first instinct gets a microphone.',
  'We have a winner. Everyone else may blame the buzzer, the lighting, or Mack.',
] as const

export const RANDOMIZED_CORRECT_REACTIONS = [
  'Correct. Mack is pleased, which is not part of the prize package.',
  'You got it. Please try to look less surprised than Mack.',
  'That answer was right. We have witnesses and a recording.',
  'Nicely done. Mack has briefly misplaced his sarcastic response.',
  'Correct! The scoreboard would like to thank your reading comprehension.',
  'A point for you, and a small dent in Mack’s certainty.',
  'Right answer. Mack will now pretend he expected that.',
  'You knew it! Mack is checking whether the question leaked.',
  'Correct. Your brain has earned a very brief standing ovation.',
  'That was sharp. Mack’s comeback is still buffering.',
] as const

export const RANDOMIZED_INCORRECT_REACTIONS = [
  'Not quite. Your confidence did arrive exactly on time.',
  'Nope. Mack has seen worse answers; he refuses to say where.',
  'A bold guess. Incorrect, but bold has excellent posture.',
  'That choice was wrong with remarkable self-assurance.',
  'The right answer was nearby. It has asked us not to tag it.',
  'No points for that one. Your dramatic pause was excellent, though.',
  'A miss. Mack is circling the answer you almost selected.',
  'Incorrect. The scoreboard is trying to be supportive about it.',
  'That was not the answer. It was, however, an answer.',
  'A tough break. Please direct complaints to the question you just skipped.',
] as const

export const FICTIONAL_COMMERCIALS: FictionalCommercial[] = [
  { id: 'snack-drawer', brand: 'SELF-CLOSING SNACK DRAWER', tagline: 'It closes eventually.', copy: 'For snacks that are technically stored, as long as nobody checks.', jingle: 'jingle-drawer' },
  { id: 'suspicious-pickle', brand: 'SUSPICIOUS PICKLE WATER', tagline: 'A brine of confidence.', copy: 'Hydration with a strong alibi and an even stronger aftertaste.', jingle: 'jingle-pickle' },
  { id: 'single-sock', brand: 'THE SINGLE SOCK CLUB', tagline: 'We found the other one. It moved on.', copy: 'Premium orphaned hosiery for feet with complicated histories.', jingle: 'jingle-socks' },
  { id: 'crumb-vacuum', brand: 'CRUMB VACUUM MINI', tagline: 'It almost gets the crumbs.', copy: 'A powerful little appliance for people who are fine with almost.', jingle: 'jingle-crumbs' },
  { id: 'confidence-seltzer', brand: 'CONFIDENCE SELTZER', tagline: 'Taste the certainty.', copy: 'No calories. Several unsupported claims. Best served before the reveal.', jingle: 'jingle-pickle' },
  { id: 'extended-blink', brand: 'EXTENDED BLINK EYE DROPS', tagline: 'Take a little longer.', copy: 'For those moments when the answer appears to be moving too quickly.', jingle: 'jingle-socks' },
  { id: 'mystery-remote', brand: 'REMOTE FINDER PRO', tagline: 'It finds everything except the remote.', copy: 'A premium locator that pairs with your keys, wallet, and unresolved feelings.', jingle: 'jingle-drawer' },
  { id: 'leftover-lid', brand: 'LEFTOVER LID EXCHANGE', tagline: 'A lid for every almost-container.', copy: 'Trade one mystery lid for another. The cycle is beautiful.', jingle: 'jingle-crumbs' },
]

export function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)] ?? items[0]!
}
