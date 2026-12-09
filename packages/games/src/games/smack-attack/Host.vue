<script setup lang="ts">
import type { GamePlugin } from '@doot-games/sdk'
import { ConfettiBurst, RoomTicket, RosterChips } from '@doot-games/ui'
import { computed, inject, ref } from 'vue'
import GameResults from '../../runtime/GameResults.vue'
import MackStudio from './MackStudio.vue'
import MackHand from './MackHand.vue'
import OpeningSequence from './OpeningSequence.vue'
import { QUESTION_BANK } from './questions'
import type { MackSettings } from './useSmackShow'
import { useSmackShow } from './useSmackShow'

defineProps<{ plugin: GamePlugin }>()
const { room, show, remaining, standings, answerCount, forceReveal, startGame, toggleMute, muted, musicVolume, narrationVolume, effectsVolume } = useSmackShow()
const devBuild = import.meta.env.DEV
const studio = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mackStudio') === '1' && devBuild
const skipMotion = ref(false)
const roundConfig = inject<{ min: number; max: number; default: number; label: string; value: number } | null>('dootRoundConfig', null)
const timersOff = inject<{ value: boolean } | null>('dootTimersOff', null)
const questionCount = computed(() => roundConfig?.value ?? 10)
const difficulty = ref<MackSettings['difficulty']>('mixed')
const bonusFrequency = ref<MackSettings['bonusFrequency']>('normal')
const timerSeconds = ref(20)
const charges = ref(1)
const finaleDuration = ref<30 | 60 | 90>(60)
const humor = ref<MackSettings['humor']>('mild')
const narration = ref(true)
const scoring = ref<MackSettings['scoring']>('standard')
const categories = ref<string[]>([])
const categoryOptions = [...new Set(QUESTION_BANK.map((q) => q.category))]
const joinUrl = computed(() => typeof window === 'undefined' ? `/play/${room.code.value}` : `${window.location.origin}/play/${room.code.value}`)
const lockedCount = computed(() => show.value?.locked?.length ?? answerCount.value)
const responseStatus = computed(() => `${lockedCount.value} answer${lockedCount.value === 1 ? '' : 's'} in`)

function start() {
  void startGame({ questionCount: questionCount.value, difficulty: difficulty.value, categories: categories.value, bonusFrequency: bonusFrequency.value, timerSeconds: timersOff?.value ? 0 : timerSeconds.value, charges: charges.value, finaleDuration: finaleDuration.value, humor: humor.value, narration: narration.value, scoring: scoring.value })
}
</script>

<template>
  <MackStudio v-if="studio" />
  <div v-else-if="room.phase.value === 'lobby'" class="lobby">
    <section class="panel ticket"><RoomTicket :code="room.code.value" :url="joinUrl" /><div class="host-voice">MACK IS OFFSCREEN<br /><span>THE HAND IS NOT</span><MackHand /></div></section>
    <section class="panel roster">
      <p class="eyebrow">TINZIA ORIGINALS · COMEDY TRIVIA</p><h1>Trivia Takedown</h1><p class="desc">A fast comedy quiz hosted by an invisible smartass and his very visible hand.</p>
      <div class="roster-heading"><b>Contestants</b><span>{{ room.players.value.length }} checked in</span></div><RosterChips :players="room.players.value" /><p class="hint">Default play uses 10 source-verified original questions and 2 verified MackBacks. The larger research library is audition-only until reviewed.</p>
      <div class="settings">
        <label v-if="roundConfig">{{ roundConfig.label }} <select v-model.number="roundConfig.value"><option v-for="n in 6" :key="n" :value="n + 4">{{ n + 4 }}</option></select></label>
        <label>Difficulty <select v-model="difficulty"><option value="mixed">Mixed</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
        <label>Categories <select v-model="categories" multiple size="3" aria-label="Enabled question categories"><option v-for="category in categoryOptions" :key="category" :value="category">{{ category }}</option></select></label>
        <label>Question timer <select v-model.number="timerSeconds"><option :value="0">Untimed (host reveals)</option><option :value="10">10 seconds</option><option :value="15">15 seconds</option><option :value="20">20 seconds</option><option :value="30">30 seconds</option></select></label>
        <label>MackBacks <select v-model="bonusFrequency"><option value="normal">One or two</option><option value="often">Two</option><option value="off">Off</option></select></label>
        <label>Lay the S’Mack charges <select v-model.number="charges"><option :value="0">Off</option><option :value="1">One per player</option><option :value="2">Two per player</option></select></label>
        <label>Finale duration <select v-model.number="finaleDuration"><option :value="30">30 seconds</option><option :value="60">60 seconds</option><option :value="90">90 seconds</option></select></label>
        <label>Humor <select v-model="humor"><option value="mild">Mild</option><option value="sharp">Sharp</option></select></label>
        <label>Scoring <select v-model="scoring"><option value="standard">Standard</option><option value="generous">Generous (+50%)</option></select></label>
      </div>
      <div class="toggles"><label><input v-model="narration" type="checkbox" /> Mack’s device narration</label><label v-if="timersOff"><input v-model="timersOff.value" type="checkbox" /> Untimed questions</label></div>
      <button class="start" type="button" :disabled="room.players.value.length < 2" @click="start">Start the show</button>
      <p v-if="room.players.value.length < 2" class="hint">At least two players need to join before Mack goes live.</p>
      <p class="hint">Phones join with this room code. Sound and narration play from this display only.</p>
    </section>
  </div>

  <template v-else-if="room.phase.value === 'results' && room.results.value">
    <GameResults :results="room.results.value as any" />
    <ConfettiBurst />
  </template>

  <main v-else class="stage" :class="[`phase-${show?.phase ?? 'opening'}`, { retro: show?.hostState === 'retro', 'no-motion': skipMotion }]" aria-live="polite">
    <div class="grain" />
    <header class="hud"><span class="brand">TRIVIA TAKEDOWN</span><span v-if="show?.question" class="round">{{ show.question.bonus ? 'MACKBACK' : `QUESTION ${show.question.index} / ${show.question.total}` }}</span><span v-if="remaining != null" :key="remaining" class="clock countdown">{{ remaining }}</span><button class="sound" type="button" @click="toggleMute">{{ muted ? '🔇' : '🔊' }}</button></header>
    <section v-if="show" class="spotlight">
      <div v-if="show.phase === 'commercial'" class="commercial"><div class="ad-label">A WORD FROM OUR FICTIONAL SPONSOR</div><h1>{{ show.commercial?.brand ?? show.caption }}</h1><div class="ad-sticker">{{ show.commercial?.tagline ?? 'SNACKS · EVENTUALLY' }}</div><p v-if="show.commercial">{{ show.commercial.copy }}</p></div>
      <div v-else-if="show.phase === 'opening'" class="title-card"><OpeningSequence :key="show.phase" :reduced-motion="skipMotion" :music-volume="musicVolume" :narration-volume="narrationVolume" :effects-volume="effectsVolume" /><div class="player-roll"><span v-for="(entrant,i) in show.scores" :key="entrant.id" :style="{animationDelay:`${i * .12}s`}">{{ entrant.name }}</span></div></div>
      <div v-else-if="show.phase === 'winner'" class="winner"><div class="kicker">THE CHAMPION</div><h1>{{ show.winner?.name ?? 'Everybody' }}</h1><p>{{ show.winner?.score ?? 0 }} points · Mack is graciously requesting a recount.</p><div class="winner-hand"><MackHand /></div><ConfettiBurst /><p class="closing">That’s the show. Thank you for playing!</p></div>
        <div v-else-if="show.phase === 'finale'" class="madness">
        <div class="return">RETURN OF THE…</div><div class="madness-hand"><MackHand /></div><h1>MACK MADNESS</h1>
        <div v-if="show.finale" class="classify"><p class="rule">{{ show.finale.rule }}</p><strong class="item">{{ show.finale.item }}</strong><div class="labels"><span>{{ show.finale.left }}</span><b>OR</b><span>{{ show.finale.right }}</span></div><p class="value">{{ show.finale.final ? 'FINAL CHALLENGE' : `+${show.finale.value} · STREAK MULTIPLIER` }}</p></div>
        <p v-else class="rule">60 seconds. Two buttons. Classify fast. All players can win.</p>
      </div>
      <div v-else-if="show.question" class="question-panel">
        <div class="kicker">{{ show.question.category }} <span>·</span> {{ show.question.difficulty }}</div>
        <h1 :key="`${show.question.turnId}-${show.question.index}`" class="question-number" :class="`qnum-${show.question.index}`">{{ show.question.prompt }}</h1>
        <div class="answers" :class="{ revealed: show.phase === 'reveal' }">
          <div v-for="(choice, i) in show.question.choices" :key="i" class="answer" :class="{ correct: show.phase === 'reveal' && show.answer === i }"><span>{{ String.fromCharCode(65 + i) }}</span>{{ choice }}</div>
        </div>
        <div class="game-status"><span>{{ responseStatus }}</span><span v-if="show.phase === 'question' && !show.question.bonus">Lay the S’Mack is available</span></div>
        <p v-if="show.phase === 'reveal'" class="explanation"><b>{{ show.resultLine }}</b><br />{{ show.explanation }}</p>
        <TransitionGroup name="board" tag="div" class="board"><div v-for="(row, i) in standings.slice(0, 6)" :key="`${row.id}-${row.score}`" class="board-row"><b>{{ i + 1 }}</b><span>{{ row.name }}</span><strong>{{ row.score.toLocaleString() }}</strong></div></TransitionGroup>
        <div v-if="show.attack" class="smack-overlay" :class="{ landed: show.attack.resolved }"><span class="impact-ring ring-one" /><span class="impact-ring ring-two" /><span class="impact-rays">✦</span><MackHand /><strong>{{ show.attack.resolved ? (show.attack.saved ? 'SAVED!' : 'S’MACK!') : 'S’MACK!' }}</strong><p>{{ show.attack.attackerName }} → {{ show.attack.targetName }}</p></div>
        <button v-if="show.phase === 'question' || show.phase === 'mackback'" type="button" class="reveal-now" @click="forceReveal = true">Reveal answers now</button>
      </div>
    </section>
    <footer v-if="show" class="captions"><span>{{ show.caption }}</span><span>{{ room.code.value }}</span></footer>
    <details v-if="show" class="audio-mix"><summary>Audio mix & motion</summary><label>Music <input v-model.number="musicVolume" type="range" min="0" max="1" step=".05" /></label><label>Narration <input v-model.number="narrationVolume" type="range" min="0" max="1" step=".05" /></label><label>Sound effects <input v-model.number="effectsVolume" type="range" min="0" max="1" step=".05" /></label><label><input v-model="skipMotion" type="checkbox" /> Skip visual animations</label><span>Playback follows the authoritative show state.</span></details>
  </main>
</template>

<style scoped>
.lobby{display:grid;grid-template-columns:.8fr 1.2fr;gap:18px;max-width:1120px;margin:auto}.panel{padding:24px;border:var(--bd) solid var(--line);border-radius:var(--radius-lg);background:var(--surface);box-shadow:var(--shadow-sm)}.ticket{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:40px}.roster h1{margin:4px 0;font-size:clamp(28px,5vw,44px)}.eyebrow,.kicker{font-size:12px;font-weight:900;letter-spacing:.14em;color:var(--primary)}.desc,.hint{color:var(--ink-soft);line-height:1.5}.roster-heading{display:flex;justify-content:space-between;margin:18px 0 10px}.roster-heading span{color:var(--ink-soft);font-size:13px}.settings{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:18px}.settings label,.toggles label{display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:750;color:var(--ink-soft)}select{font:inherit;padding:9px 10px;border:var(--bd) solid var(--line-soft);border-radius:9px;background:var(--surface-2);color:var(--ink)}.toggles{display:flex;flex-wrap:wrap;gap:16px;margin:14px 0}.toggles label{display:flex;flex-direction:row;align-items:center}.start{width:100%;border:0;border-radius:12px;background:var(--primary);color:var(--primary-ink);padding:15px;font:900 18px inherit;cursor:pointer}.start:disabled{opacity:.5;cursor:not-allowed}.stage{position:relative;isolation:isolate;display:flex;flex-direction:column;min-height:78vh;overflow:hidden;padding:20px 28px;border-radius:24px;color:#fff;background:radial-gradient(ellipse at 50% 15%,#493357,#151321 72%);text-align:center}.stage.retro{background:radial-gradient(ellipse at 50% 10%,#813865,#322050 56%,#10111c)}.grain{position:absolute;inset:0;z-index:-1;opacity:.18;background:repeating-linear-gradient(0deg,transparent 0 3px,#000 4px 5px);pointer-events:none}.hud{display:flex;align-items:center;justify-content:center;gap:18px}.brand{font-weight:1000;letter-spacing:.12em;color:#ffd36b}.round{font-size:12px;font-weight:900;letter-spacing:.1em;padding:6px 10px;border:1px solid #ffffff4b;border-radius:30px}.clock{font-size:20px;font-weight:950;width:40px;height:40px;display:grid;place-items:center;border:2px solid #ffd36b;border-radius:50%}.sound{border:0;background:transparent;color:#fff;font-size:21px;cursor:pointer}.spotlight{flex:1;display:grid;place-items:center;position:relative}.question-panel{width:min(900px,96%);display:flex;flex-direction:column;align-items:center;gap:13px;padding:10px}.question-panel h1{font-size:clamp(25px,4vw,44px);line-height:1.12;max-width:25ch;margin:0}.answers{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:min(720px,100%)}.answer{display:flex;align-items:center;gap:11px;text-align:left;padding:13px;border:2px solid #ffffff36;border-radius:12px;background:#ffffff12;font-size:clamp(15px,2.2vw,20px);font-weight:800;transition:transform .2s,background .2s}.answer span{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#ffffff25}.answer.correct{border-color:#66e6a0;background:#145e45;transform:scale(1.03)}.game-status{display:flex;justify-content:space-between;gap:12px;width:min(720px,100%);color:#e4ddec;font-size:13px}.explanation{max-width:65ch;margin:0;color:#f8e8c2;line-height:1.45}.board{display:flex;flex-wrap:wrap;justify-content:center;gap:7px}.board-row{display:flex;gap:8px;align-items:center;padding:5px 9px;border-radius:8px;background:#ffffff14;font-size:13px}.board-row b,.board-row strong{color:#ffd36b}.board-row strong{margin-left:3px}.captions{display:flex;justify-content:space-between;gap:12px;min-height:24px;color:#f7e8c8;font-weight:700}.title-card h1,.winner h1,.madness h1{font-size:clamp(38px,7vw,76px);line-height:.96;text-shadow:0 5px 0 #0007}.title-card strong,.madness h1{color:#ffd36b}.commercial{max-width:700px;padding:30px;border:3px dashed #ffd36b;border-radius:20px;background:#241d37}.commercial h1{font-size:clamp(26px,5vw,50px)}.ad-label,.return{font-size:13px;font-weight:900;letter-spacing:.17em;color:#ffd36b}.ad-sticker{display:inline-block;transform:rotate(-8deg);padding:12px;border:3px solid #fff;border-radius:50%;font-weight:1000}.winner h1{color:#ffd36b}.winner p{font-size:20px}.madness{width:min(880px,98%)}.return{font-size:clamp(20px,4vw,36px)}.classify{margin:auto;padding:14px 20px;border:2px solid #ffd36b;border-radius:18px;background:#ffffff12}.rule{font-weight:800}.item{display:block;margin:10px;font-size:clamp(28px,5vw,55px)}.labels{display:flex;justify-content:center;align-items:center;gap:20px}.labels span{padding:10px 16px;border-radius:10px;background:#fff;color:#222;font-size:clamp(15px,2.5vw,24px);font-weight:900}.labels b{color:#ffd36b}.value{font-size:13px;font-weight:900;letter-spacing:.1em}.smack-overlay{position:absolute;inset:0;z-index:8;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#090712ce;animation:fade .15s ease-out}.smack-overlay .hand{font-size:clamp(100px,24vw,250px);filter:drop-shadow(0 8px 0 #7c213b);animation:slam .55s cubic-bezier(.2,.7,.25,1) both}.smack-overlay strong{font-size:clamp(36px,8vw,84px);color:#ffcf60;text-shadow:0 5px #812446}.smack-overlay p{font-weight:900;font-size:20px}.landed .hand{animation:land .35s ease-out both}.phase-reveal .question-panel{animation:rise .4s ease-out}.retro .grain{opacity:.3}@keyframes fade{from{opacity:0}to{opacity:1}}@keyframes slam{from{transform:translateY(-80vh) rotate(-35deg) scale(1.4)}to{transform:translateY(0) rotate(0) scale(1)}}@keyframes land{50%{transform:scale(.75,1.14)}to{transform:scale(1)}}@keyframes rise{from{transform:translateY(12px);opacity:.4}to{transform:none;opacity:1}}
@media(max-width:800px){.lobby{grid-template-columns:1fr}.ticket{display:flex;gap:16px;padding:16px}.ticket :deep(.room-ticket){max-width:100%}.host-voice{font-size:15px}.host-voice .mack-hand{width:min(90px,20vw);margin:8px auto 0}.stage{min-height:72vh;padding:14px}.settings{grid-template-columns:1fr}.hud{gap:8px}.brand{font-size:12px}.game-status{font-size:11px}.answers{grid-template-columns:1fr}.board-row{font-size:11px}}
@media(prefers-reduced-motion:reduce){.answer,.stage *, .smack-overlay .hand{animation:none!important;transition:none!important}}
.audio-mix{position:absolute;z-index:10;right:16px;bottom:54px;padding:10px 14px;border:1px solid #fff4;border-radius:10px;background:#171421ef;text-align:left;font-size:12px}.audio-mix summary{cursor:pointer;font-weight:900}.audio-mix label{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:6px 0}.audio-mix input[type=range]{width:110px}.audio-mix span{display:block;color:#ddd;font-size:10px}.closing{animation:credits 6s linear infinite alternate}.question-number{animation:numberIn .45s cubic-bezier(.2,.8,.2,1) both}.phase-opening .title-card h1{animation:titlePop .9s ease-out both}.phase-commercial .commercial{animation:commercialIn .55s ease-out both}.phase-finale .return{animation:rewindTitle .9s ease-out both}
.question-number.qnum-1{animation-name:q1}.question-number.qnum-2{animation-name:q2}.question-number.qnum-3{animation-name:q3}.question-number.qnum-4{animation-name:q4}.question-number.qnum-5{animation-name:q5}.question-number.qnum-6{animation-name:q6}.question-number.qnum-7{animation-name:q7}.question-number.qnum-8{animation-name:q8}.question-number.qnum-9{animation-name:q9}.question-number.qnum-10{animation-name:q10}
.no-motion *{animation:none!important;transition:none!important;scroll-behavior:auto!important}@media(prefers-reduced-motion:reduce){.stage *{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
@keyframes numberIn{from{opacity:0;transform:translateY(32px) rotateX(55deg) scale(.8)}to{opacity:1;transform:none}}@keyframes titlePop{from{opacity:0;transform:scale(.6) rotate(-5deg)}to{opacity:1;transform:none}}@keyframes commercialIn{from{opacity:0;transform:translateY(30px) rotate(-2deg)}to{opacity:1;transform:none}}@keyframes rewindTitle{0%{opacity:0;filter:blur(8px);transform:scaleX(1.8)}100%{opacity:1;filter:none;transform:none}}@keyframes credits{to{transform:translateY(-7px);opacity:.6}}
.player-roll{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}.player-roll span{padding:6px 10px;border:1px solid #ffd36b77;border-radius:30px;color:#ffe7aa;font-weight:800;animation:entrant .6s ease-out both}.board-enter-active,.board-leave-active{transition:transform .3s ease,opacity .3s ease}.board-enter-from,.board-leave-to{opacity:0;transform:translateY(8px) scale(.94)}.board-row strong{animation:scorePulse .5s ease-out}.no-motion .player-roll span,.no-motion .board-row strong{animation:none!important}
@keyframes entrant{from{opacity:0;transform:translateY(12px) scale(.8)}to{opacity:1;transform:none}}@keyframes scorePulse{50%{transform:scale(1.25);color:#ff5d69}}
@keyframes q1{from{opacity:0;transform:translateY(-35px) scale(.75)}to{opacity:1;transform:none}}@keyframes q2{from{opacity:0;transform:scale(1.3)}to{opacity:1;transform:none}}@keyframes q3{from{opacity:0;transform:rotateX(70deg)}to{opacity:1;transform:none}}@keyframes q4{from{opacity:0;transform:translateX(-45px) skew(-8deg)}to{opacity:1;transform:none}}@keyframes q5{from{opacity:0;transform:translateX(45px) skew(8deg)}to{opacity:1;transform:none}}@keyframes q6{from{opacity:0;filter:blur(10px);transform:scale(.86)}to{opacity:1;filter:none;transform:none}}@keyframes q7{from{opacity:0;transform:translateY(30px) rotate(4deg)}to{opacity:1;transform:none}}@keyframes q8{from{opacity:0;transform:scaleX(1.5)}to{opacity:1;transform:none}}@keyframes q9{from{opacity:0;transform:translateY(-20px) rotate(-3deg)}to{opacity:1;transform:none}}@keyframes q10{from{opacity:0;transform:scale(.5) rotate(8deg)}to{opacity:1;transform:none}}
.countdown{animation:tick .45s ease-out}@keyframes tick{50%{transform:scale(1.18);border-color:#ff5d69}}
.host-voice{position:relative;color:var(--ink);text-align:center;font-size:clamp(18px,3vw,30px);font-weight:1000;letter-spacing:.08em}.host-voice span{color:var(--primary)}.host-voice .mack-hand{width:min(170px,35vw);margin:24px auto 0;animation:idle-hand 2.4s ease-in-out infinite}@keyframes idle-hand{50%{transform:translateY(-10px) rotate(7deg)}}.winner-hand .mack-hand{width:min(230px,40vw);margin:auto;animation:cheer-hand .7s ease-in-out 3 alternate}@keyframes cheer-hand{to{transform:rotate(18deg) translateY(-14px)}}.madness-hand{position:absolute;right:4%;top:20%;opacity:.28;pointer-events:none}.madness-hand .mack-hand{width:min(190px,27vw);transform:rotate(18deg)}.smack-overlay .mack-hand{width:min(350px,54vw);animation:slam .55s cubic-bezier(.2,.7,.25,1) both}.smack-overlay.landed .mack-hand{animation:land .35s ease-out both}
.lobby{--bg:#14171b;--bg-2:#1a1e23;--surface:#20252c;--surface-2:#283039;--ink:#f3f0ea;--ink-soft:#b7bec7;--mute:#8a939e;--line:#3a444f;--line-soft:#3a444f;--primary:#19c2ae;--primary-ink:#14171b;--c1:#ffb23f;--c4:#19c2ae;--c5:#ffb23f;background:#14171b;color:#f3f0ea;padding:clamp(14px,3vw,32px);min-height:100vh;box-sizing:border-box}.stage{background:radial-gradient(ellipse at 50% 12%,#23514d,#171d22 70%)}.stage.retro{background:radial-gradient(ellipse at 50% 10%,#23514d,#26393a 56%,#101418)}.commercial{background:#232d2d}.smack-overlay{background:#090e11e8}.smack-overlay .hand{filter:drop-shadow(0 8px 0 #10645d)}.smack-overlay strong{color:#ffb23f;text-shadow:0 5px #5b4018}.answer.correct{border-color:#19c2ae;background:#15514f}.board-row b,.board-row strong{color:#ffb23f}
</style>

<style scoped>
.question-panel:has(.smack-overlay.landed){animation:slam-recoil .42s cubic-bezier(.18,.72,.24,1) both}
.board-row strong{animation:score-flash .62s cubic-bezier(.18,.8,.24,1);color:#ffbd49}
@keyframes slam-recoil{0%,100%{transform:translateX(0)}18%{transform:translateX(-1.1%) rotate(-.25deg)}38%{transform:translateX(.85%) rotate(.2deg)}58%{transform:translateX(-.4%)}78%{transform:translateX(.2%)}}
@keyframes score-flash{0%{transform:scale(1)}42%{transform:scale(1.23);color:#20d6cd;text-shadow:0 0 16px #20d6cd88}100%{transform:scale(1);color:#ffbd49;text-shadow:none}}
.no-motion .question-panel:has(.smack-overlay.landed),.no-motion .board-row strong{animation:none!important}
@media(prefers-reduced-motion:reduce){.question-panel:has(.smack-overlay.landed),.board-row strong{animation:none!important}}
.smack-overlay{overflow:hidden;background:#090e11e8}.smack-overlay:before{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 43%,#ffb23f44,transparent 55%);animation:impact-flash .48s ease-out both}.smack-overlay .mack-hand{position:relative;z-index:1;filter:drop-shadow(0 10px 0 #10645d) drop-shadow(0 0 26px #19c2ae88)}.smack-overlay strong,.smack-overlay p{position:relative;z-index:2}.impact-ring{position:absolute;top:37%;left:50%;width:24vmin;height:24vmin;border:5px solid #ffb23f;border-radius:50%;opacity:0;transform:translate(-50%,-50%) scale(.2);pointer-events:none}.landed .ring-one{animation:ring-burst .6s cubic-bezier(.12,.65,.2,1) both}.landed .ring-two{animation:ring-burst .72s .08s cubic-bezier(.12,.65,.2,1) both;border-color:#19c2ae}.impact-rays{position:absolute;z-index:0;top:13%;color:#fff0b0;font-size:clamp(100px,28vw,300px);line-height:1;opacity:0;transform:scale(.2) rotate(-20deg);text-shadow:0 0 28px #ffb23f;pointer-events:none}.landed .impact-rays{animation:rays-burst .38s .05s ease-out both}
@keyframes impact-flash{0%{opacity:0}22%{opacity:1}100%{opacity:.15}}@keyframes ring-burst{0%{opacity:.95;transform:translate(-50%,-50%) scale(.2)}100%{opacity:0;transform:translate(-50%,-50%) scale(3.4)}}@keyframes rays-burst{0%{opacity:0;transform:scale(.2) rotate(-20deg)}45%{opacity:.9;transform:scale(1.1) rotate(8deg)}100%{opacity:0;transform:scale(1.8) rotate(24deg)}}
.no-motion .impact-ring,.no-motion .impact-rays,.no-motion .smack-overlay:before{animation:none!important;opacity:0!important}@media(prefers-reduced-motion:reduce){.impact-ring,.impact-rays,.smack-overlay:before{animation:none!important;opacity:0!important}}
</style>
