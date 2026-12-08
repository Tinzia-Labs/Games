<script setup lang="ts">
import { flagshipGames, gameCatalog } from '@doot-games/games/catalog'
import { GameCover } from '@doot-games/ui'
import { computed, ref } from 'vue'

const code = ref('')
function join() {
  const c = code.value.trim().toUpperCase()
  if (c.length === 4) navigateTo(`/play/${c}`)
}

interface SavedGameSummary {
  id: string
  pluginId: string
  title: string
  themeId: string
  authorName: string | null
  authorHandle: string | null
  coverImage: string | null
  description: string | null
  featured: boolean
  createdAt: number
}
const { data: pub } = await useFetch<{ games: SavedGameSummary[] }>('/api/games', {
  default: () => ({ games: [] }),
})
const publicGames = computed(() => pub.value?.games ?? [])
// Rails only appear once there's a real shelf to browse (no thin/empty rows).
const MIN_RAIL = 5
const enoughCommunity = computed(() => publicGames.value.length >= MIN_RAIL)
// Admin-featured games lead the rail, then newest first within each group.
const fresh = computed(() =>
  [...publicGames.value]
    .sort((a, b) => Number(b.featured) - Number(a.featured) || b.createdAt - a.createdAt)
    .slice(0, 8),
)
const typeName = (id: string) => gameCatalog.find((c) => c.id === id)?.name ?? id

// Tinzia Originals: lead with the marquee flagships in a hand-picked order, then the
// rest alphabetically for a predictable, scannable rail.
const FLAGSHIP_LEAD = ['smack-attack', 'retro-arcade', 'circuit-cypher', 'quiz-or-die', 'quip-clash', 'open-mic']
const flagshipsSorted = [...flagshipGames].sort((a, b) => {
  const ai = FLAGSHIP_LEAD.indexOf(a.id)
  const bi = FLAGSHIP_LEAD.indexOf(b.id)
  if (ai !== -1 || bi !== -1) return (ai === -1 ? Infinity : ai) - (bi === -1 ? Infinity : bi)
  return a.name.localeCompare(b.name)
})

useDootSeo({
  title: 'Games by Tinzia-Labs · Game Night',
  description: 'Good games. Great company. Browse party games, host them on a screen, and let everyone join from a phone.',
})
</script>

<template>
  <main class="game-night">
    <div class="wrap">
      <section class="night-hero">
        <div class="night-heading"><span class="night-kicker">TINZIA ORIGINALS · GAME NIGHT</span><h1>Game Night</h1><p>Good games. Great company.</p></div>
        <NuxtLink to="/game/smack-attack" class="tt-spotlight" aria-label="Play Trivia Takedown">
          <div class="tt-art"><GameCover title="Trivia Takedown" type="smack-attack" ratio="16 / 9" /></div>
          <div class="tt-copy"><span class="tt-label"><i /> TINZIA ORIGINAL · FEATURED GAME</span><h2>Trivia Takedown</h2><p>Big questions. Bigger smack talk. Mack's running the show.</p><span class="tt-cta">Host a game <b>→</b></span></div>
          <span class="tt-mark" aria-hidden="true">TT</span>
        </NuxtLink>
        <nav class="home-tiles" aria-label="Game Night shortcuts">
          <NuxtLink :to="`/game/${flagshipsSorted[0]?.id ?? 'retro-arcade'}`" class="home-tile quick-tile"><span class="tile-icon">▶</span><span><b>Quick Play</b><small>Pick a game and get the room going</small></span><i>→</i></NuxtLink>
          <NuxtLink to="/explore" class="home-tile"><span class="tile-icon amber">▦</span><span><b>Library</b><small>Browse the full collection</small></span><i>→</i></NuxtLink>
          <div id="join" class="home-tile join-tile"><span class="tile-icon">⌕</span><span class="join-copy"><b>Join a Game</b><small>Enter the room code from your host</small><span class="join-form"><input v-model="code" placeholder="ROOM CODE" maxlength="4" aria-label="Room code" @keyup.enter="join" @input="code = code.toUpperCase()" /><button @click="join">Join</button></span></span></div>
          <NuxtLink to="/editor/custom" class="home-tile"><span class="tile-icon amber">✳</span><span><b>Game Builder</b><small>Make a game night your own</small></span><i>→</i></NuxtLink>
        </nav>
      </section>

      <!-- Tinzia Originals: ready to play -->
      <section class="section">
        <div class="section-head">
          <div><span class="kicker">Ready to play</span><h2>Tinzia Originals</h2></div>
          <NuxtLink class="more" to="/explore">See all &rarr;</NuxtLink>
        </div>
        <div class="rail">
          <NuxtLink v-for="g in flagshipsSorted" :key="g.id" :to="`/game/${g.id}`" class="card rail-card">
            <GameCover :title="g.name" :type="g.id" />
            <div class="card-body">
              <div class="card-title">{{ g.name }}</div>
              <p class="rail-desc">{{ g.description }}</p>
              <span class="card-cta">Host now &rarr;</span>
            </div>
          </NuxtLink>
        </div>
      </section>

      <!-- Fresh from creators (right after the flagships; only once there's a real shelf) -->
      <section v-if="enoughCommunity" class="section">
        <div class="section-head">
          <div><span class="kicker">New this week</span><h2>Fresh from creators</h2></div>
          <NuxtLink class="more" to="/explore">See all &rarr;</NuxtLink>
        </div>
        <div class="rail">
          <div v-for="g in fresh" :key="g.id" class="card rail-card card-link">
            <NuxtLink :to="`/g/${g.id}`" class="card-stretch" :aria-label="`${g.title}, view and host`" />
            <GameCover :title="g.title" :type="g.pluginId" :image="g.coverImage" />
            <span v-if="g.featured" class="feat-badge">Featured</span>
            <div class="card-body">
              <div class="card-title">{{ g.title }}</div>
              <p v-if="g.description" class="rail-desc">{{ g.description }}</p>
              <div v-else class="card-meta"><span class="badge type">{{ typeName(g.pluginId) }}</span></div>
              <NuxtLink v-if="g.authorHandle" :to="`/u/@${g.authorHandle}`" class="card-by card-by-link">by @{{ g.authorHandle }}</NuxtLink>
              <p v-else-if="g.authorName" class="card-by">by {{ g.authorName }}</p>
            </div>
          </div>
        </div>
      </section>

      <!-- How Game Night works: the three-step flow -->
      <section class="section how">
        <div class="section-head"><div><span class="kicker">Three steps</span><h2>How Game Night works</h2></div></div>
        <div class="how-steps">
          <div class="how-step" style="--accent: var(--c4)">
            <div class="how-top">
              <div class="how-icon">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 16 8" /><path d="m13.5 6 4.5 4.5" /><path d="M18.4 3.2l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9z" fill="currentColor" stroke="none" /></svg>
              </div>
              <span class="how-num">1</span>
            </div>
            <h4>Pick or make a game</h4>
            <p>Choose a Tinzia Original or build your own. Pick a theme for the lobby and play experience.</p>
          </div>
          <div class="how-step" style="--accent: var(--c2)">
            <div class="how-top">
              <div class="how-icon">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>
              </div>
              <span class="how-num">2</span>
            </div>
            <h4>Put it on the big screen</h4>
            <p>Open it on a TV, a projector, or a shared laptop. A join code and QR appear for the room.</p>
          </div>
          <div class="how-step" style="--accent: var(--primary)">
            <div class="how-top">
              <div class="how-icon">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></svg>
              </div>
              <span class="how-num">3</span>
            </div>
            <h4>Everyone plays along</h4>
            <p>The crowd joins from their phones, answers each round, and the results pop on screen.</p>
          </div>
        </div>
      </section>

      <!-- Build a custom game: the differentiator, with a peek at the editor's rounds -->
      <section class="section">
        <div class="section-head">
          <div><span class="kicker">Make your own</span><h2>Build a custom game</h2></div>
          <NuxtLink class="more" to="/create">More ways to create &rarr;</NuxtLink>
        </div>
        <div class="cbuild card-link">
          <NuxtLink to="/editor/custom" class="card-stretch" aria-label="Open the custom game builder" />
          <div class="cbuild-text">
            <p class="cbuild-lead">
              A game is a stack of rounds, and you pick the mix. Trivia, polls, drawing, write-and-vote,
              hot takes, and more, all in one game. Choose a theme, drop in your content, and host it.
              No account needed to host.
            </p>
            <div class="cbuild-actions">
              <span class="btn btn-primary btn-lg">Open the builder &rarr;</span>
              <NuxtLink to="/create" class="cbuild-sub">or start from a single round type &rarr;</NuxtLink>
            </div>
          </div>
          <div class="cbuild-shot">
            <img
              src="/home-editor.jpg"
              width="1600"
              height="1295"
              loading="lazy"
              alt="The Games builder editing a custom game: a rounds rail with poll, guess, hivemind, and survey rounds, the survey round open for editing, and a live phone preview beside it."
            />
          </div>
        </div>
      </section>

    </div>
  </main>
</template>

<style scoped>
.game-night{min-height:70vh;padding:0 0 36px;background:#14171B;color:#F3F0EA}.game-night .wrap{max-width:1320px}.night-hero{padding:50px 0 24px}.night-heading{text-align:center;margin-bottom:30px}.night-kicker{font:700 11px/1.4 var(--font-mono,monospace);letter-spacing:.2em;color:#19C2AE}.night-heading h1{margin:8px 0 4px;font:800 clamp(42px,6vw,68px)/1 var(--font-display,system-ui);letter-spacing:-.04em}.night-heading p{margin:0;color:#B7BEC7;font-size:18px}.home-tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px}.home-tile{min-height:132px;display:flex;align-items:flex-start;gap:13px;padding:18px;border:1px solid #3A444F;border-radius:14px;background:linear-gradient(150deg,#20252C,#1A1E23);color:#F3F0EA;box-shadow:0 10px 30px #0003;transition:transform .16s ease,border-color .16s ease,background .16s ease}.home-tile:hover{transform:translateY(-3px);border-color:#19C2AE;background:#26343B}.home-tile b{display:block;margin:2px 0 7px;font-size:18px}.home-tile small{display:block;color:#B7BEC7;font-size:12px;line-height:1.4}.home-tile i{margin-left:auto;color:#19C2AE;font-style:normal;font-size:22px}.quick-tile{border-color:#19C2AE;background:linear-gradient(145deg,#173c3d,#202b31)}.tile-icon{width:38px;height:38px;display:grid;place-items:center;flex:none;border-radius:10px;background:#19C2AE;color:#14171B;font-size:16px;font-weight:900}.tile-icon.amber{background:#FFB23F}.join-tile{min-height:132px}.join-copy{min-width:0;flex:1}.join-form{display:flex;gap:4px;margin-top:12px;border:1px solid #3A444F;border-radius:8px;background:#14171B;overflow:hidden}.join-form input{width:100%;min-width:0;border:0;outline:0;padding:8px 9px;background:transparent;color:#F3F0EA;font:700 11px var(--font-mono,monospace);letter-spacing:.1em}.join-form button{border:0;padding:0 12px;background:#19C2AE;color:#14171B;font-weight:900}.game-night .section{color:#F3F0EA}.game-night .section-head h2{color:#F3F0EA}.game-night .section-head .kicker{color:#19C2AE}.game-night .more{color:#19C2AE}.game-night .rail-card,.game-night .cbuild{border-color:#3A444F;background:#1A1E23;color:#F3F0EA}.game-night .card-title,.game-night .how-step h4{color:#F3F0EA}.game-night .rail-desc,.game-night .cbuild-lead,.game-night .how-step p{color:#B7BEC7}.game-night .how-step{border-color:#3A444F;background:#1A1E23}.game-night .home-tile:focus-visible{outline:3px solid #FFB23F;outline-offset:3px}@media(max-width:1000px){.home-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.night-hero{padding:30px 0 14px}.night-heading{margin-bottom:20px}.night-heading p{font-size:15px}.home-tiles{grid-template-columns:1fr;gap:9px}.home-tile{min-height:104px;padding:14px}.game-night .wrap{padding:0 16px}}@media(prefers-reduced-motion:reduce){.home-tile{transition:none}}
.hero-text {
  min-width: 0;
}
.joinbig {
  display: flex;
  align-items: center;
  border: var(--bd) solid var(--line);
  border-radius: 999px;
  overflow: hidden;
  background: var(--surface);
  box-shadow: var(--shadow);
}
.joinbig input {
  border: none;
  outline: none;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 18px;
  padding: 14px 8px 14px 20px;
  /* Wide enough that the letter-spaced "ENTER CODE" placeholder is never clipped. */
  width: 188px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--ink);
}
.joinbig button {
  border: none;
  background: var(--ink);
  color: var(--bg);
  font-weight: 800;
  padding: 0 24px;
  align-self: stretch;
  cursor: pointer;
}
.hero-foot {
  margin-top: 22px;
  display: flex;
  align-items: center;
  gap: 16px;
  color: var(--ink-soft);
  font-size: 14px;
  font-weight: 600;
}
.facepile {
  display: flex;
}
.facepile span {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 2.5px solid var(--bg);
  margin-left: -9px;
  display: grid;
  place-items: center;
  font-family: var(--font-display);
  font-weight: 800;
  font-size: 12px;
  color: #fff;
}
.facepile span:first-child {
  margin-left: 0;
}
.hero-vis {
  position: relative;
  min-height: 380px;
}
.screen {
  position: absolute;
  inset: 6% 12% 18% 0;
  background: var(--surface);
  border: var(--bd) solid var(--line);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow);
  overflow: hidden;
  transform: rotate(-2deg);
}
.scr-top {
  height: 34px;
  background: var(--surface-2);
  border-bottom: var(--bd) solid var(--line-soft);
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 14px;
}
.scr-top i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--line-soft);
}
.scr-body {
  padding: 18px 18px 0;
  display: flex;
  flex-direction: column;
  gap: 11px;
}
.scr-q {
  font-family: var(--font-display);
  font-weight: 800;
  font-size: 21px;
  line-height: 1.05;
}
.scr-img {
  height: 84px;
  border-radius: 12px;
  border: var(--bd) solid var(--line-soft);
  background: linear-gradient(135deg, var(--c4), var(--c3));
  position: relative;
  overflow: hidden;
}
.scr-img::after {
  content: '';
  position: absolute;
  inset: 0;
  background-image: radial-gradient(rgba(255, 255, 255, 0.5) 1.5px, transparent 1.6px);
  background-size: 13px 13px;
  opacity: 0.5;
}
.scr-opts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.scr-opt {
  display: flex;
  align-items: center;
  gap: 8px;
  border: var(--bd) solid var(--line-soft);
  border-radius: 11px;
  padding: 8px 10px;
  font-weight: 700;
  font-size: 13px;
  position: relative;
  overflow: hidden;
}
.scr-opt b {
  width: 22px;
  height: 22px;
  border-radius: 7px;
  background: var(--surface-2);
  display: grid;
  place-items: center;
  font-family: var(--font-display);
  font-size: 13px;
  flex: none;
}
.scr-opt .fill {
  position: absolute;
  inset: 0 auto 0 0;
  background: color-mix(in srgb, var(--primary) 20%, transparent);
}
.scr-opt span {
  position: relative;
}
.phone {
  position: absolute;
  right: -2%;
  bottom: 0;
  width: 118px;
  height: 228px;
  background: var(--ink);
  border-radius: 26px;
  padding: 8px;
  box-shadow: var(--shadow);
  transform: rotate(6deg);
}
.phone .pscr {
  width: 100%;
  height: 100%;
  background: var(--primary);
  border-radius: 18px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 11px;
  padding: 14px;
  text-align: center;
}
.phone .pscr .ttl {
  font-family: var(--font-display);
  font-weight: 800;
  color: var(--primary-ink);
  font-size: 15px;
  line-height: 1.05;
}
.phone .pscr .opt {
  width: 100%;
  background: rgba(255, 255, 255, 0.92);
  border-radius: 11px;
  padding: 9px;
  font-weight: 800;
  font-size: 12px;
  color: #241910;
}
.phone .pscr .opt.sel {
  background: var(--ink);
  color: #fff;
}
.float-badge {
  position: absolute;
  background: var(--surface);
  border: var(--bd) solid var(--line);
  border-radius: 14px;
  padding: 8px 12px;
  box-shadow: var(--shadow);
  font-weight: 800;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 7px;
  z-index: 2;
}
.float-badge .ic {
  width: 17px;
  height: 17px;
  stroke: currentColor;
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.fb-1 {
  top: 2%;
  left: 8%;
  transform: rotate(-6deg);
  color: var(--c2);
}
.fb-2 {
  bottom: 6%;
  left: 2%;
  transform: rotate(5deg);
  color: var(--c3);
}
.more {
  color: var(--primary);
  font-weight: 700;
  font-size: 14px;
}
.rail {
  display: flex;
  gap: 18px;
  overflow-x: auto;
  padding: 6px 2px 14px;
  scroll-snap-type: x mandatory;
}
.rail-card {
  min-width: 248px;
  scroll-snap-align: start;
}
.feat-badge {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 3;
  pointer-events: none;
  background: var(--primary);
  color: var(--primary-ink);
  font-weight: 800;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 4px 10px;
  border-radius: 999px;
  box-shadow: var(--shadow-sm);
}
.card-by {
  margin: 8px 0 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-soft);
}
.rail-desc {
  font-size: 14px;
  color: var(--ink-soft);
  line-height: 1.5;
  margin: 0 0 12px;
  min-height: 42px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.card-cta {
  display: inline-block;
  color: var(--primary);
  font-weight: 800;
  font-size: 14px;
}
/* Build-a-custom-game band: pitch on the left, a real screenshot of the builder on
   the right (the full editor layout: rounds rail + the open round + phone preview). */
.cbuild {
  display: grid;
  grid-template-columns: minmax(280px, 360px) 1fr;
  gap: 32px;
  align-items: center;
  padding: 30px 32px;
  border-radius: var(--radius-lg);
  /* Neutral panel; the screenshot inside carries the color. */
  background: linear-gradient(135deg, var(--surface), var(--surface-2));
  border: var(--bd) solid var(--line);
  box-shadow: var(--shadow-sm);
  transition: transform 0.12s, box-shadow 0.12s;
}
.cbuild:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow), var(--glow) color-mix(in srgb, var(--primary) 35%, transparent);
}
.cbuild-lead {
  font-size: 16px;
  color: var(--ink-soft);
  line-height: 1.6;
  margin: 0 0 18px;
  max-width: 56ch;
}
.cbuild-actions {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
}
.cbuild-sub {
  position: relative;
  z-index: 2;
  color: var(--primary);
  font-weight: 700;
  font-size: 14px;
}
/* Builder screenshot ------------------------------------------------------------- */
.cbuild-shot {
  min-width: 0;
}
.cbuild-shot img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 12px;
  border: var(--bd) solid var(--line);
  box-shadow: var(--shadow);
}
/* On a narrow column the screenshot stacks below the pitch and scales the whole
   layout down to fit, rather than dropping panes. */
@media (max-width: 760px) {
  .cbuild {
    grid-template-columns: 1fr;
  }
}
/* How Game Night works: playful three-step flow */
.how-steps {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 22px;
}
/* dashed connector threading the gaps between cards */
.how-steps::before {
  content: '';
  position: absolute;
  top: 54px;
  left: 9%;
  right: 9%;
  border-top: 3px dashed var(--line-soft);
  z-index: 0;
}
.how-step {
  --accent: var(--primary);
  position: relative;
  z-index: 1;
  background: var(--surface);
  border: var(--bd) solid var(--line);
  border-radius: var(--radius-lg);
  padding: 24px 24px 26px;
  box-shadow: var(--shadow-sm);
  overflow: hidden;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}
/* soft accent wash bleeding from the top-right corner */
.how-step::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  width: 150px;
  height: 150px;
  background: radial-gradient(circle at top right, color-mix(in srgb, var(--accent) 24%, transparent), transparent 70%);
  pointer-events: none;
}
.how-step:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow), var(--glow) color-mix(in srgb, var(--accent) 42%, transparent);
}
.how-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.how-icon {
  width: 56px;
  height: 56px;
  border-radius: 16px;
  display: grid;
  place-items: center;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 14%, var(--surface));
  border: var(--bd) solid color-mix(in srgb, var(--accent) 45%, var(--line-soft));
  box-shadow: var(--shadow-sm);
  transform: rotate(-6deg);
  transition: transform 0.15s ease;
}
.how-step:hover .how-icon {
  transform: rotate(0deg) scale(1.06);
}
.how-icon svg {
  width: 28px;
  height: 28px;
  stroke: currentColor;
  fill: none;
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.how-num {
  position: relative;
  font-family: var(--font-display);
  font-weight: 800;
  font-size: 58px;
  line-height: 1;
  color: var(--accent);
  opacity: 0.24;
}
.how-step h4 {
  position: relative;
  font-size: 21px;
  font-weight: 800;
  margin: 0 0 8px;
}
.how-step p {
  position: relative;
  font-size: 15px;
  color: var(--ink-soft);
  line-height: 1.55;
  margin: 0;
}
.tt-spotlight{position:relative;isolation:isolate;display:grid;grid-template-columns:minmax(260px,.9fr) 1fr;align-items:center;gap:clamp(24px,5vw,64px);min-height:290px;margin:0 0 18px;padding:clamp(20px,4vw,48px);overflow:hidden;border:1px solid #3c6461;border-radius:22px;background:radial-gradient(ellipse at 80% 50%,#244744 0,transparent 48%),linear-gradient(120deg,#1d282b,#1a1e22 64%);color:#f3f0ea;text-decoration:none;box-shadow:0 24px 60px #0005;transition:border-color .18s ease,transform .18s ease}.tt-spotlight:hover{transform:translateY(-2px);border-color:#19c2ae}.tt-art{position:relative;z-index:1;overflow:hidden;border:1px solid #49615d;border-radius:15px;box-shadow:0 18px 32px #0005}.tt-art :deep(.cover){height:auto;aspect-ratio:16/9;border:0}.tt-copy{position:relative;z-index:1}.tt-label{display:flex;align-items:center;gap:9px;color:#80d7c9;font:700 10px/1.4 var(--font-mono,monospace);letter-spacing:.16em}.tt-label i{width:8px;height:8px;border-radius:50%;background:#ffb23f;box-shadow:0 0 14px #ffb23f}.tt-copy h2{margin:15px 0 8px;font:800 clamp(34px,5vw,58px)/.98 var(--font-display,system-ui);letter-spacing:-.045em}.tt-copy p{max-width:410px;margin:0;color:#c3c9cc;font-size:clamp(15px,1.7vw,18px);line-height:1.55}.tt-cta{display:inline-flex;align-items:center;gap:18px;margin-top:24px;padding:12px 17px;border-radius:9px;background:#ffb23f;color:#171b1e;font-weight:850}.tt-cta b{font-size:19px}.tt-mark{position:absolute;z-index:-1;right:24px;bottom:-72px;color:#ffffff08;font:900 210px/.9 var(--font-display,system-ui);letter-spacing:-.12em}
@media (max-width: 980px) {
  .tt-spotlight{grid-template-columns:minmax(220px,.8fr) 1fr;gap:24px}
  .how-steps {
    grid-template-columns: 1fr;
  }
  .how-steps::before {
    display: none;
  }
}
@media (max-width: 860px) {
  .hero-vis {
    min-height: 320px;
  }
}
/* Phones: let the join box fill the row so "ENTER CODE" isn't clipped, and let
   the primary CTA go full-width beneath it. */
@media (max-width: 560px) {
  .night-hero{padding-top:30px}.night-heading{margin-bottom:20px}.tt-spotlight{grid-template-columns:1fr;gap:20px;margin-bottom:14px;padding:18px;border-radius:17px}.tt-art{max-width:100%}.tt-copy h2{margin-top:10px}.tt-cta{margin-top:16px}.tt-mark{right:12px;bottom:-24px;font-size:130px}
  .hero-cta {
    width: 100%;
  }
  .joinbig {
    width: 100%;
  }
  .joinbig input {
    width: auto;
    flex: 1;
    min-width: 0;
  }
  .hero-cta .btn-lg {
    width: 100%;
  }
}
</style>
