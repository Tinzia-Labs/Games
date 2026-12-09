export const GAMEPLAY_SITUATIONS = [
  'all-correct', 'all-incorrect', 'only-one-correct', 'timeout', 'winning-streak', 'losing-streak',
  'lead-change', 'tie', 'comeback', 'successful-sabotage', 'failed-sabotage', 'close-finish',
] as const

export type GameplaySituation = typeof GAMEPLAY_SITUATIONS[number]
export type DialogueLine = { id: string; assetId: string; text: string }

const line = (situation: GameplaySituation, number: number, text: string): DialogueLine => ({
  id: `${situation}-${String(number).padStart(2, '0')}`,
  assetId: `mack.gameplay.${situation}.${String(number).padStart(2, '0')}`,
  text,
})

export const CONTEXTUAL_DIALOGUE: Record<GameplaySituation, DialogueLine[]> = {
  'all-correct': [
    line('all-correct', 1, 'Everybody got it right. I had a much longer speech prepared.'),
    line('all-correct', 2, 'A clean sweep. Someone check the answer key for leaks.'),
    line('all-correct', 3, 'All correct. The room has briefly become suspiciously competent.'),
    line('all-correct', 4, 'Every player nailed it. Mack would like a recount of the recount.'),
    line('all-correct', 5, 'Perfect round. Your group chat is going to be unbearable.'),
    line('all-correct', 6, 'Everybody knew that one. I blame the question for being reasonable.'),
    line('all-correct', 7, 'A full house of right answers. Please return to your usual chaos.'),
    line('all-correct', 8, 'Look at that. Teamwork, if we are being generous with the word.'),
    line('all-correct', 9, 'Every single answer was right. We are checking the building for a hidden tutor.'),
    line('all-correct', 10, 'You all got it. Mack’s prepared insult has been returned to the warehouse.'),
    line('all-correct', 11, 'Everybody nailed it. The answer key is asking who gave you the study guide.'),
  ],
  'all-incorrect': [
    line('all-incorrect', 1, 'Not one correct answer. The wrong choices have formed a support group.'),
    line('all-incorrect', 2, 'The entire room missed it. You have achieved synchronized confusion.'),
    line('all-incorrect', 3, 'A unanimous miss. Finally, something everyone can agree on.'),
    line('all-incorrect', 4, 'Nobody got that right. The answer was not hiding; it was standing there.'),
    line('all-incorrect', 5, 'Zero correct. Somewhere, a trivia book just closed itself.'),
    line('all-incorrect', 6, 'Every answer was wrong. The confidence, though, was beautifully shared.'),
    line('all-incorrect', 7, 'A group effort, in the sense that everybody contributed a mistake.'),
    line('all-incorrect', 8, 'The board says no. The board has asked me to say it more gently.'),
    line('all-incorrect', 9, 'Not one of you found the answer. A group project with no surviving group.'),
    line('all-incorrect', 10, 'The whole room missed. On the bright side, nobody has to carry the team.'),
  ],
  'only-one-correct': [
    line('only-one-correct', 1, 'One person got it. The rest of you may now form a study group.'),
    line('only-one-correct', 2, 'A solo correct answer. Please enjoy your very brief victory lap.'),
    line('only-one-correct', 3, 'One right answer in the room. That player is legally insufferable now.'),
    line('only-one-correct', 4, 'Only one of you knew it. At least the winner of this question is settled.'),
    line('only-one-correct', 5, 'A single correct answer. Mack would name names, but the scoreboard already did.'),
    line('only-one-correct', 6, 'One sharp mind. Several people who were confidently nearby.'),
    line('only-one-correct', 7, 'That was a one-person operation. The others provided moral support.'),
    line('only-one-correct', 8, 'One player got it right. The room has identified its temporary expert.'),
    line('only-one-correct', 9, 'One correct answer. That player is now accepting questions and unreasonable praise.'),
    line('only-one-correct', 10, 'Just one of you knew it. We found the adult supervision.'),
  ],
  timeout: [
    line('timeout', 1, 'Time ran out. The answer has been waiting patiently this whole time.'),
    line('timeout', 2, 'A timeout. Your thumbs have filed a motion for more thinking time.'),
    line('timeout', 3, 'The clock got an answer. It says you were taking too long.'),
    line('timeout', 4, 'Some of you ran out of time. The question would like its twenty seconds back.'),
    line('timeout', 5, 'No answer before the buzzer. The silence was very confident.'),
    line('timeout', 6, 'The timer expired while your answer was still in committee.'),
    line('timeout', 7, 'A few phones stayed quiet. Even the wrong answers had a chance.'),
    line('timeout', 8, 'Time is up. Your indecision has been entered into the permanent record.'),
    line('timeout', 9, 'The buzzer beat you. It has no trivia knowledge, just excellent timing.'),
    line('timeout', 10, 'Time expired. Your answer was apparently still in the rehearsal stage.'),
    line('timeout', 11, 'The clock hit zero. Your group chat can submit its alternate answer after the show.'),
  ],
  'winning-streak': [
    line('winning-streak', 1, 'That makes three straight. Confidence is becoming a safety issue.'),
    line('winning-streak', 2, 'Another correct answer. The streak has requested its own dressing room.'),
    line('winning-streak', 3, 'You are on a run. Mack is checking the fine print on the rules.'),
    line('winning-streak', 4, 'The streak continues. Try not to make the rest of the room look at it.'),
    line('winning-streak', 5, 'Three in a row. The scoreboard is starting to take this personally.'),
    line('winning-streak', 6, 'Another hit. Your brain has apparently renewed its subscription.'),
    line('winning-streak', 7, 'Still perfect. Mack has quietly moved your name to the suspicious list.'),
    line('winning-streak', 8, 'Another one right. The streak is now legally allowed to rent a car.'),
  ],
  'losing-streak': [
    line('losing-streak', 1, 'That is three misses. We can rebuild confidence after the commercial.'),
    line('losing-streak', 2, 'The streak continues, though “streak” is doing a lot of work here.'),
    line('losing-streak', 3, 'Another miss. Your answer strategy remains impressively consistent.'),
    line('losing-streak', 4, 'Three in a row. Somewhere, your first instinct is asking for representation.'),
    line('losing-streak', 5, 'The wrong-answer streak lives on. It has started a podcast.'),
    line('losing-streak', 6, 'Another miss. Let us pause for a moment of respectful confusion.'),
    line('losing-streak', 7, 'The streak survives. Your answer sheet has developed a theme.'),
    line('losing-streak', 8, 'Another wrong one. At least your consistency is finally showing up.'),
  ],
  'lead-change': [
    line('lead-change', 1, 'We have a new leader. The old leader has requested a brief commercial break.'),
    line('lead-change', 2, 'The top spot just changed hands. The scoreboard is enjoying the drama.'),
    line('lead-change', 3, 'A lead change! Please keep your hands inside the standings.'),
    line('lead-change', 4, 'The lead has moved. Nobody tell the previous leader it was this easy.'),
    line('lead-change', 5, 'New name at the top. Mack is pretending this was in the script.'),
    line('lead-change', 6, 'The standings have flipped. At least one group chat is being drafted.'),
    line('lead-change', 7, 'New leader. The old leader is learning that “temporary” can hurt.'),
    line('lead-change', 8, 'We have a fresh name on top. The scoreboard loves a little workplace drama.'),
  ],
  tie: [
    line('tie', 1, 'We have a tie. Nobody move; the scoreboard is deciding how dramatic to be.'),
    line('tie', 2, 'Dead even at the top. Mack has prepared two identical winner envelopes.'),
    line('tie', 3, 'A tie for first. The trophy budget is suddenly complicated.'),
    line('tie', 4, 'The leaders are level. Their smugness may now be shared.'),
    line('tie', 5, 'Tied at the top. One of you will have to be impressive again.'),
    line('tie', 6, 'A draw on the board. The drama department is thrilled.'),
    line('tie', 7, 'The leaders are tied. Mack has ordered one trophy and a very sharp marker.'),
    line('tie', 8, 'Nobody has the lead. Everyone has an opinion about why.'),
    line('tie', 9, 'A tie at the top. Nobody gets bragging rights; everybody gets an acceptance speech.'),
  ],
  comeback: [
    line('comeback', 1, 'That is a comeback. The scoreboard has asked for a moment alone.'),
    line('comeback', 2, 'From the back of the pack to the front. Mack hates a predictable story.'),
    line('comeback', 3, 'You were trailing. Past tense. That was an inconveniently good answer.'),
    line('comeback', 4, 'The comeback is real. Someone tell the leader to stop checking the rearview mirror.'),
    line('comeback', 5, 'You have climbed back into this game. Mack will allow one inspirational montage.'),
    line('comeback', 6, 'A late surge! The scoreboard is trying to act like it saw this coming.'),
    line('comeback', 7, 'You have returned from the dead zone. The scoreboard is updating its obituary.'),
    line('comeback', 8, 'That comeback has momentum. Mack is looking for the emergency brakes.'),
  ],
  'successful-sabotage': [
    line('successful-sabotage', 1, 'The target got it right. The giant hand has been politely returned to sender.'),
    line('successful-sabotage', 2, 'Sabotage survived. The hand will be writing a strongly worded note.'),
    line('successful-sabotage', 3, 'Nice save. The attacker just sponsored the target’s points.'),
    line('successful-sabotage', 4, 'The target knew it. That slap has become an expensive compliment.'),
    line('successful-sabotage', 5, 'A successful defense! The hand is reconsidering its career.'),
    line('successful-sabotage', 6, 'The S’Mack missed its mark. The target may gloat for three seconds.'),
    line('successful-sabotage', 7, 'The target held on. The attacker has learned the hand is not a guarantee.'),
    line('successful-sabotage', 8, 'They survived the slap and kept the points. That is a very specific skill.'),
    line('successful-sabotage', 9, 'The target stayed right. The hand has been asked to review its aim.'),
  ],
  'failed-sabotage': [
    line('failed-sabotage', 1, 'The target missed. The hand has completed its paperwork.'),
    line('failed-sabotage', 2, 'Sabotage lands! Two thousand points are changing hands and friendships.'),
    line('failed-sabotage', 3, 'A miss under pressure. The hand says thank you for your cooperation.'),
    line('failed-sabotage', 4, 'The target blinked. The attacker did not. Points have noticed.'),
    line('failed-sabotage', 5, 'The slap found its mark. Please direct all complaints to the giant hand.'),
    line('failed-sabotage', 6, 'That defense folded. The scoreboard is calling it a hostile takeover.'),
    line('failed-sabotage', 7, 'The sabotage worked. Two players are reviewing their friendship agreement.'),
    line('failed-sabotage', 8, 'The target missed, the points moved, and the hand wants a performance bonus.'),
    line('failed-sabotage', 9, 'That wrong answer cost points and trust. The hand accepts neither as a tip.'),
  ],
  'close-finish': [
    line('close-finish', 1, 'That final score is close enough to need a photo finish.'),
    line('close-finish', 2, 'The margin is tiny. Mack is checking whether fractions are allowed.'),
    line('close-finish', 3, 'A nail-biter of a finish. The scoreboard could use a lie-down.'),
    line('close-finish', 4, 'That was nearly a tie. The final point has a very large ego.'),
    line('close-finish', 5, 'Separated by a sliver. Please do not measure it with the giant hand.'),
    line('close-finish', 6, 'The finish was absurdly close. Mack had to zoom in on the numbers.'),
    line('close-finish', 7, 'That margin is tiny enough to need its own agent.'),
    line('close-finish', 8, 'One question separated you. The replay crew is measuring it with a ruler.'),
  ],
}

export function nextContextualDialogue(situation: GameplaySituation, usedIds: Set<string>, bank: Record<GameplaySituation, DialogueLine[]> = CONTEXTUAL_DIALOGUE): DialogueLine {
  const available = (bank[situation] ?? []).filter((candidate) => !usedIds.has(candidate.id))
  const fallback = Object.values(bank).flat().filter((candidate) => !usedIds.has(candidate.id))
  const pool = available.length ? available : fallback
  const selected = pool[Math.floor(Math.random() * pool.length)] ?? { id: `${situation}-disabled`, assetId: '', text: '' }
  usedIds.add(selected.id)
  return selected
}
