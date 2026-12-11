import type { MackSound } from './audio'

export type FictionalCommercial = {
  id: string
  brand: string
  tagline: string
  copy: string
  jingle: Extract<MackSound, `jingle-${string}`>
  visual: 'drawer' | 'pickle' | 'sock' | 'vacuum' | 'seltzer' | 'drops' | 'remote' | 'lid'
  beats: Array<{ scene: string; line: string }>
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
  { id: 'snack-drawer', brand: 'SELF-CLOSING SNACK DRAWER', tagline: 'It closes eventually.', copy: 'For snacks that are technically stored, as long as nobody checks.', jingle: 'jingle-drawer', visual: 'drawer', beats: [{ scene: 'A snack drawer springs open by itself.', line: 'Tired of closing your snack drawer? Let it close itself.' }, { scene: 'A cookie gets caught halfway in the drawer.', line: 'The new model closes gently, unless a cookie is negotiating.' }, { scene: 'The drawer shuts with one crumb left outside.', line: 'Self-Closing Snack Drawer. It closes eventually. Terms include crumbs.' }] },
  { id: 'suspicious-pickle', brand: 'SUSPICIOUS PICKLE WATER', tagline: 'A brine of confidence.', copy: 'Hydration with a strong alibi and an even stronger aftertaste.', jingle: 'jingle-pickle', visual: 'pickle', beats: [{ scene: 'A pickle jar wears a tiny detective hat.', line: 'Need hydration with a little mystery? Meet Suspicious Pickle Water.' }, { scene: 'The jar produces a tiny glass and refuses questions.', line: 'Every bottle is crisp, refreshing, and maintaining its innocence.' }, { scene: 'A cucumber-shaped shadow slips offscreen.', line: 'Suspicious Pickle Water. A brine of confidence. No further questions.' }] },
  { id: 'single-sock', brand: 'THE SINGLE SOCK CLUB', tagline: 'We found the other one. It moved on.', copy: 'Premium orphaned hosiery for feet with complicated histories.', jingle: 'jingle-socks', visual: 'sock', beats: [{ scene: 'One sock stands alone under a spotlight.', line: 'Laundry took your other sock? We have heard its side of the story.' }, { scene: 'A sock checks a tiny suitcase and waves goodbye.', line: 'Join a community of premium orphaned hosiery.' }, { scene: 'The sock poses on a velvet pillow.', line: 'The Single Sock Club. We found the other one. It moved on.' }] },
  { id: 'crumb-vacuum', brand: 'CRUMB VACUUM MINI', tagline: 'It almost gets the crumbs.', copy: 'A powerful little appliance for people who are fine with almost.', jingle: 'jingle-crumbs', visual: 'vacuum', beats: [{ scene: 'A toy-sized vacuum approaches a cookie crumb.', line: 'Crumbs everywhere? This tiny vacuum is emotionally ready.' }, { scene: 'The vacuum catches one crumb and misses three.', line: 'It picks up some of them. The rest become floor décor.' }, { scene: 'The vacuum celebrates beside a very visible crumb.', line: 'Crumb Vacuum Mini. It almost gets the crumbs.' }] },
  { id: 'confidence-seltzer', brand: 'CONFIDENCE SELTZER', tagline: 'Taste the certainty.', copy: 'No calories. Several unsupported claims. Best served before the reveal.', jingle: 'jingle-seltzer', visual: 'seltzer', beats: [{ scene: 'A sparkling can steps onto a tiny podium.', line: 'Walk into any question with Confidence Seltzer.' }, { scene: 'A bubble pops as a player second-guesses an answer.', line: 'It cannot improve your odds, but it can improve your posture.' }, { scene: 'The can accepts a medal it made itself.', line: 'Confidence Seltzer. Taste the certainty. Results may vary wildly.' }] },
  { id: 'extended-blink', brand: 'EXTENDED BLINK EYE DROPS', tagline: 'Take a little longer.', copy: 'For those moments when the answer appears to be moving too quickly.', jingle: 'jingle-drops', visual: 'drops', beats: [{ scene: 'A countdown clock spins while a bottle arrives late.', line: 'Questions moving too fast? Meet Extended Blink.' }, { scene: 'A pair of eyes takes a leisurely blink.', line: 'One drop helps you blink through several excellent opportunities.' }, { scene: 'The clock rings while the bottle reads instructions.', line: 'Extended Blink. Take a little longer. The timer disagrees.' }] },
  { id: 'mystery-remote', brand: 'REMOTE FINDER PRO', tagline: 'It finds everything except the remote.', copy: 'A premium locator that pairs with your keys, wallet, and unresolved feelings.', jingle: 'jingle-remote', visual: 'remote', beats: [{ scene: 'A locator pings every object except a remote.', line: 'Lost your remote again? Remote Finder Pro is on the case.' }, { scene: 'Keys, wallet and a sandwich light up on a map.', line: 'It finds your keys, wallet, and something you were saving.' }, { scene: 'The couch cushions glow; the remote remains missing.', line: 'Remote Finder Pro. It finds everything except the remote.' }] },
  { id: 'leftover-lid', brand: 'LEFTOVER LID EXCHANGE', tagline: 'A lid for every almost-container.', copy: 'Trade one mystery lid for another. The cycle is beautiful.', jingle: 'jingle-lid', visual: 'lid', beats: [{ scene: 'A mismatched plastic lid rolls into frame.', line: 'Have a drawer full of lids with no known containers?' }, { scene: 'Two lids meet, compare shapes and swap places.', line: 'Trade your mystery lid for somebody else’s mystery lid.' }, { scene: 'A container gets a lid that almost fits.', line: 'Leftover Lid Exchange. A lid for every almost-container.' }] },
  { id: 'cable-drawer', brand: 'CABLE DRAWER SORTER', tagline: 'Find the cable. Lose the afternoon.', copy: 'A premium organizer for cords whose devices have been discontinued.', jingle: 'jingle-cables', visual: 'drawer', beats: [{ scene: 'A drawer opens to reveal a nest of unlabeled cables.', line: 'Meet Cable Drawer Sorter, the first organizer brave enough to look inside.' }, { scene: 'A hand tests twelve plugs against one mystery device.', line: 'Every cord gets a label. None of the labels explain what it does.' }, { scene: 'The drawer closes on one stubborn cable.', line: 'Cable Drawer Sorter. Find the cable. Lose the afternoon.' }] },
  { id: 'apology-button', brand: 'AUTOMATIC APOLOGY BUTTON', tagline: 'Sorry-ish, on demand.', copy: 'For people who need to apologize before they know what happened.', jingle: 'jingle-excuse', visual: 'remote', beats: [{ scene: 'A giant red button lights up beside a spilled drink.', line: 'Did something go wrong near you? Press Automatic Apology Button.' }, { scene: 'The button says sorry while its owner walks away.', line: 'It says the words, so you can keep making the same choices.' }, { scene: 'The button is pressed again for no clear reason.', line: 'Automatic Apology Button. Sorry-ish, on demand. Conditions apply.' }] },
  { id: 'crunch-mute', brand: 'CRUNCH MUTE BUTTON', tagline: 'Silence the snack. Eventually.', copy: 'A premium remote control button that makes no difference to the sound of chips.', jingle: 'jingle-crunch', visual: 'remote', beats: [{ scene: 'A remote gains an oversized mute button beside an open chip bag.', line: 'Movie night ruined by a loud snack? Introducing Crunch Mute Button.' }, { scene: 'Someone presses mute; the chip crunch continues at full volume.', line: 'It mutes the television, the radio, and one very small corner of your hope.' }, { scene: 'The snack eater presses the button and crunches louder.', line: 'Crunch Mute Button. Silence the snack. Eventually. Results may vary.' }] },
  { id: 'coupon-archive', brand: 'COUPON ARCHIVE', tagline: 'Savings you almost made.', copy: 'A climate-controlled drawer of expired discounts and unfulfilled shopping intentions.', jingle: 'jingle-coupon', visual: 'drawer', beats: [{ scene: 'A drawer slides open to reveal neatly filed expired coupons.', line: 'Still saving coupons you forgot to use? Give those almost-savings a proper home.' }, { scene: 'A coupon marked “20% off” receives a tiny archival label.', line: 'Coupon Archive preserves the deal you meant to claim before it expired in 2019.' }, { scene: 'The drawer closes as a fresh coupon expires outside it.', line: 'Coupon Archive. Savings you almost made. Membership does not include savings.' }] },
  { id: 'excuse-elevator', brand: 'THE EXCUSE ELEVATOR', tagline: 'Accountability is on another floor.', copy: 'A private lift that carries responsibility somewhere you cannot see it.', jingle: 'jingle-alibi', visual: 'remote', beats: [{ scene: 'Elevator doors open onto an empty lobby; a tiny “Not It” button lights up.', line: 'Have you made a small mistake and need it to become a building-wide mystery? Try the Excuse Elevator.' }, { scene: 'Buttons labeled Traffic, Mercury, and “My Calendar Did This” illuminate.', line: 'Choose a floor. Traffic. Mercury retrograde. Or the classic: my calendar did this without consulting me.' }, { scene: 'The doors close as a clipboard labeled Accountability waits outside.', line: 'The Excuse Elevator. Accountability is on another floor. It has been waiting there for quite a while.' }] },
  { id: 'excuse-waiting-room', brand: 'THE EXCUSE WAITING ROOM', tagline: 'Your reason will be with you shortly.', copy: 'A calming waiting room for the explanation you have not invented yet.', jingle: 'jingle-queue', visual: 'drawer', beats: [{ scene: 'A numbered ticket machine prints “Reason: pending.”', line: 'Did someone ask why you are late, and your brain has opened a blank document? Take a number.' }, { scene: 'A clock advances while a potted plant wears a tiny name badge.', line: 'Relax in our waiting room. We have complimentary water, a plant with better follow-through, and absolutely no useful answers.' }, { scene: 'A receptionist calls “Excuse 42,” then quietly takes the next ticket.', line: 'The Excuse Waiting Room. Your reason will be with you shortly. Please remain as unprepared as you are.' }] },
  { id: 'receipt-therapy', brand: 'RECEIPT THERAPY', tagline: 'Your purchases are ready to talk.', copy: 'A supportive filing service for the things you bought during one weird week.', jingle: 'jingle-receipt', visual: 'drawer', beats: [{ scene: 'A receipt unrolls across the floor like a tiny paper runway.', line: 'Do your impulse purchases keep appearing in the bank statement like surprise guests? Welcome to Receipt Therapy.' }, { scene: 'A receipt is placed on a tiny couch beside a calculator.', line: 'We listen while each transaction explains what it thought the budget meant.' }, { scene: 'A folder labeled “Definitely Needed” closes over a receipt for a novelty mug.', line: 'Receipt Therapy. Your purchases are ready to talk. Your budget is not taking questions.' }] },
  { id: 'pto-pardon', brand: 'PTO PARDON VENDING MACHINE', tagline: 'Your day off has been pre-excused.', copy: 'A ticket dispenser that supplies a convincing reason after you have already booked the trip.', jingle: 'jingle-pardon', visual: 'remote', beats: [{ scene: 'A vending machine prints a ticket labeled “family thing, details pending.”', line: 'Need a day off and a reason that sounds like it has been approved by a committee? Try PTO Pardon.' }, { scene: 'A calendar flips to vacation while a tiny printer feeds out increasingly vague excuses.', line: 'Choose from “appointment,” “personal matter,” or the deluxe “I said I would explain, then got busy.”' }, { scene: 'The machine prints “enjoy your trip” while a manager walks past holding a clipboard.', line: 'PTO Pardon. Your day off has been pre-excused. It does not actually talk to your manager.' }] },
  { id: 'meeting-mute', brand: 'MEETING MUTE BUTTON', tagline: 'Perfectly timed. Technically.', copy: 'A desk remote that mutes you one sentence after you needed it.', jingle: 'jingle-meeting', visual: 'remote', beats: [{ scene: 'A remote sits beside an open laptop as a video meeting begins.', line: 'Say hello to the Meeting Mute Button. It has one job and a very relaxed sense of timing.' }, { scene: 'Someone says “You’re on mute” before the button finally lights up.', line: 'It activates right after you explain your weekend to twelve silent coworkers.' }, { scene: 'The button proudly displays a tiny green check mark.', line: 'Meeting Mute Button. Perfectly timed. Technically. Please repeat the important part.' }] },
  { id: 'spare-room-museum', brand: 'SPARE ROOM MUSEUM', tagline: 'Preserve the box. Someday means someday.', copy: 'Climate-controlled exhibits for packages you might need if you move in 2041.', jingle: 'jingle-museum', visual: 'drawer', beats: [{ scene: 'A cardboard box sits on a velvet display stand beneath a museum light.', line: 'Does your home contain boxes for appliances you no longer own? Give them the respect they demand.' }, { scene: 'A curator places a tiny plaque on an empty phone box.', line: 'We preserve every carton, twist tie, and instruction sheet you saved for reasons no one can recall.' }, { scene: 'A visitor reaches for a box; a rope barrier drops.', line: 'Spare Room Museum. Preserve the box. Someday means someday. Admission is one more box.' }] },
  { id: 'pantry-restocker', brand: 'PANTRY RESTOCKER 3000', tagline: 'It remembers what you forgot.', copy: 'An inventory system that tracks every snack except the one you came in for.', jingle: 'jingle-pantry', visual: 'drawer', beats: [{ scene: 'A pantry shelf rotates like a game-show prize wall.', line: 'Meet Pantry Restocker 3000, the future of knowing what is in the cupboard.' }, { scene: 'A clipboard lists beans, crackers, beans again, and “mystery tin.”', line: 'It counts every can and labels the crackers, but the snack you wanted has gone undercover.' }, { scene: 'A shelf slides closed as a hand reaches for it.', line: 'Pantry Restocker 3000. It remembers what you forgot. It cannot remember why you walked in.' }] },
]

export function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)] ?? items[0]!
}
