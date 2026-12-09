<script setup lang="ts">
import { flagshipGames, gameCatalog } from '@doot-games/games/catalog'
import { themeList } from '@doot-games/themes'
import { GameCover } from '@doot-games/ui'
import { computed, ref } from 'vue'

interface SavedGameSummary {
  id: string
  pluginId: string
  title: string
  themeId: string
  visibility: 'private' | 'unlisted' | 'public'
  authorName: string | null
  authorHandle: string | null
  description: string | null
  coverImage: string | null
  createdAt: number
}
const { data: pub } = await useFetch<{ games: SavedGameSummary[] }>('/api/games')
const publicGames = computed(() => pub.value?.games ?? [])
const typeName = (id: string) => gameCatalog.find((c) => c.id === id)?.name ?? id

// ---- filters -------------------------------------------------------------
const search = ref('')
const typeFilter = ref<string>('all')
const themeFilter = ref<string>('all')
const types = computed(() => gameCatalog.map((c) => ({ id: c.id, name: c.name })))

useDootSeo({
  title: 'Browse party games · Games by Tinzia-Labs',
  description: 'Ready-to-play Tinzia Originals plus games made by the community. Host any of them on a big screen.',
})

const q = computed(() => search.value.trim().toLowerCase())
function textMatch(title: string, type: string) {
  return !q.value || title.toLowerCase().includes(q.value) || typeName(type).toLowerCase().includes(q.value)
}

// Tinzia Originals: ready-to-play flagships, hosted directly. Listed
// alphabetically by name for a predictable, scannable grid.
const originals = computed(() =>
  flagshipGames
    .filter((g) => typeFilter.value === 'all' || g.id === typeFilter.value)
    .filter((g) => themeFilter.value === 'all') // flagships are theme-agnostic
    .filter((g) => textMatch(g.name, g.id))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name)),
)
// Community: public games published by others.
const community = computed(() =>
  publicGames.value
    .filter((g) => typeFilter.value === 'all' || g.pluginId === typeFilter.value)
    .filter((g) => themeFilter.value === 'all' || g.themeId === themeFilter.value)
    .filter((g) => textMatch(g.title, g.pluginId)),
)

// Spotlight Trivia Takedown in the top feature slot (fall back to the first flagship
// if it is ever removed).
const FEATURED_ID = 'smack-attack'
const featured = computed(
  () => flagshipGames.find((g) => g.id === FEATURED_ID) ?? flagshipGames[0] ?? null,
)
</script>

<template>
  <main class="library-page">
    <div class="wrap">
      <section class="section" style="padding-top: 34px">
        <div class="section-head" style="margin-bottom: 18px">
          <div><span class="kicker">Discover</span><h2>Explore games</h2></div>
        </div>

        <div class="toolbar">
          <div class="search">
            <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></svg>
            <input v-model="search" type="search" placeholder="Search games or topics" aria-label="Search games" />
          </div>
          <div class="chips">
            <div class="chip-row chip-row-type">
              <span id="filter-type-lbl" class="filter-lbl">Type</span>
              <div class="chip-scroll" role="group" aria-labelledby="filter-type-lbl">
                <button class="chip" :class="{ on: typeFilter === 'all' }" :aria-pressed="typeFilter === 'all'" @click="typeFilter = 'all'">All</button>
                <button v-for="t in types" :key="t.id" class="chip" :class="{ on: typeFilter === t.id }" :aria-pressed="typeFilter === t.id" @click="typeFilter = t.id">{{ t.name }}</button>
              </div>
            </div>
            <div class="chip-row chip-row-theme">
              <span id="filter-theme-lbl" class="filter-lbl">Theme</span>
              <div class="chip-scroll" role="group" aria-labelledby="filter-theme-lbl">
                <button class="chip" :class="{ on: themeFilter === 'all' }" :aria-pressed="themeFilter === 'all'" @click="themeFilter = 'all'">All</button>
                <button v-for="t in themeList" :key="t.id" class="chip" :class="{ on: themeFilter === t.id }" :aria-pressed="themeFilter === t.id" @click="themeFilter = t.id">{{ t.name }}</button>
              </div>
            </div>
          </div>
        </div>

        <!-- featured Game From Doot -->
        <NuxtLink v-if="featured" :to="`/game/${featured.id}`" class="feature">
          <div class="fcontent">
            <span class="fkick">Featured · Tinzia Original</span>
            <h2>{{ featured.name }}</h2>
            <p>{{ featured.description }}</p>
            <span class="btn btn-primary">Host now</span>
          </div>
          <div class="fart"><GameCover :title="featured.name" :type="featured.id" :height="200" /></div>
        </NuxtLink>
      </section>

      <!-- Tinzia Originals: ready to play -->
      <section v-if="originals.length" class="section">
        <div class="section-head"><div><span class="kicker">Ready to play</span><h2>Tinzia Originals</h2></div></div>
        <div class="grid">
          <NuxtLink v-for="g in originals" :key="g.id" :to="`/game/${g.id}`" class="card">
            <GameCover :title="g.name" :type="g.id" />
            <div class="card-body">
              <div class="card-title">{{ g.name }}</div>
              <p class="card-desc">{{ g.description }}</p>
              <span class="card-cta">Host now &rarr;</span>
            </div>
          </NuxtLink>
        </div>
      </section>

      <!-- Community: public games -->
      <section class="section">
        <div class="section-head"><div><span class="kicker">From the community</span><h2>Public games</h2></div></div>
        <div v-if="community.length" class="grid">
          <div v-for="g in community" :key="g.id" class="card card-link">
            <NuxtLink :to="`/g/${g.id}`" class="card-stretch" :aria-label="`${g.title}, view and host`" />
            <GameCover :title="g.title" :type="g.pluginId" :image="g.coverImage" />
            <div class="card-body">
              <div class="card-title">{{ g.title }}</div>
              <p v-if="g.description" class="card-desc">{{ g.description }}</p>
              <div class="card-meta">
                <span class="badge type">{{ typeName(g.pluginId) }}</span>
                <span class="badge">{{ g.themeId }}</span>
              </div>
              <NuxtLink v-if="g.authorHandle" :to="`/u/@${g.authorHandle}`" class="card-by card-by-link">by @{{ g.authorHandle }}</NuxtLink>
              <p v-else-if="g.authorName" class="card-by">by {{ g.authorName }}</p>
              <span class="card-cta">View &amp; host &rarr;</span>
            </div>
          </div>
        </div>
        <p v-else class="empty">
          No public games yet. <NuxtLink to="/create" class="explore-link">Build one</NuxtLink> and set it public to see it here.
        </p>
      </section>
    </div>
  </main>
</template>

<style scoped>
.library-page{min-height:100vh;padding-bottom:48px;background:#14171b;color:#f3f0ea}.library-page .wrap{max-width:1320px}.library-page .section-head h2{color:#f3f0ea}.library-page .section-head .kicker{color:#19c2ae}.library-page .search{background:#20252c;border-color:#3a444f;box-shadow:0 8px 24px #0003}.library-page .search .ic{color:#19c2ae}.library-page .search input{color:#f3f0ea}.library-page .chip{background:#20252c;border-color:#3a444f;color:#b7bec7}.library-page .chip:hover{border-color:#19c2ae;color:#f3f0ea}.library-page .chip.on{background:#19c2ae;border-color:#19c2ae;color:#14171b}.library-page .feature{grid-template-columns:1.05fr 1fr;border-color:#3c6461;background:radial-gradient(ellipse at 78% 42%,#244744 0,transparent 45%),linear-gradient(120deg,#1d282b,#1a1e23 64%);color:#f3f0ea}.library-page .feature:hover{border-color:#19c2ae;transform:translateY(-2px)}.library-page .fcontent{padding:clamp(22px,4vw,48px)}.library-page .fcontent h2{font-size:clamp(34px,5vw,58px);line-height:.98;letter-spacing:-.045em}.library-page .fcontent p{color:#c3c9cc}.library-page .fcontent .btn{background:#ffb23f;color:#171b1e;border:0}.library-page .fart{min-height:260px}.library-page .fart :deep(.cover){border:0}.library-page .grid .card{overflow:hidden;border-color:#343d46;background:linear-gradient(155deg,#20252c,#191d22);color:#f3f0ea;box-shadow:0 12px 30px #0004;transition:transform .16s ease,border-color .16s ease}.library-page .grid .card:hover{transform:translateY(-3px);border-color:#19c2ae}.library-page .grid .card-body{padding:16px}.library-page .grid .card-title{color:#f3f0ea}.library-page .card-desc,.library-page .card-by{color:#b7bec7}.library-page .card-cta,.library-page .explore-link{color:#19c2ae}
.toolbar {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 26px;
}
.search {
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--surface);
  border: var(--bd) solid var(--line);
  border-radius: 999px;
  padding: 13px 20px;
  box-shadow: var(--shadow-sm);
}
.search input {
  border: none;
  outline: none;
  background: transparent;
  font-size: 16px;
  font-weight: 600;
  width: 100%;
  color: var(--ink);
  font-family: inherit;
}
.search input::placeholder {
  color: var(--mute);
}
.search .ic {
  flex: none;
  width: 20px;
  height: 20px;
  stroke: currentColor;
  fill: none;
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  color: var(--ink-soft);
}
.chips {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
/* One quiet, single-line row per filter group. The chips scroll sideways rather
   than wrapping into a tall block that crowds the page. */
.chip-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  position: relative;
}
.chip-row-type::after,
.chip-row-theme::after {
  position: absolute;
  z-index: 1;
  top: 0;
  right: 0;
  display: grid;
  width: 32px;
  height: 100%;
  place-items: center;
  background: linear-gradient(90deg, transparent, #14171b 58%);
  color: #19c2ae;
  content: '›';
  font-size: 22px;
  font-weight: 800;
  pointer-events: none;
}
.chip-row-theme::after { display: none; }
.chip-scroll {
  display: flex;
  gap: 9px;
  align-items: center;
  overflow-x: auto;
  flex-wrap: nowrap;
  padding-bottom: 2px;
  scrollbar-width: thin;
  -ms-overflow-style: none;
  scroll-snap-type: x proximity;
}
.chip-scroll::-webkit-scrollbar {
  height: 5px;
}
.chip-scroll::-webkit-scrollbar-thumb {
  background: var(--line);
  border-radius: 999px;
}
.filter-lbl {
  flex: none;
  width: 46px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--mute);
}
.chip {
  flex: none;
  scroll-snap-align: start;
  border: var(--bd) solid var(--line-soft);
  background: var(--surface);
  border-radius: 999px;
  padding: 8px 15px;
  font-weight: 700;
  font-size: 13px;
  color: var(--ink-soft);
  cursor: pointer;
  transition: all 0.12s;
  font-family: inherit;
}
@media (max-width: 760px) {
  .chip-row-theme::after { display: grid; }
}
.chip:hover {
  border-color: var(--line);
  color: var(--ink);
}
.chip.on {
  background: var(--ink);
  color: var(--bg);
  border-color: var(--line);
}
.feature {
  display: grid;
  grid-template-columns: 1.1fr 1fr;
  background: var(--surface);
  border: var(--bd) solid var(--line);
  border-radius: var(--radius-lg);
  overflow: hidden;
  box-shadow: var(--shadow);
  text-decoration: none;
  color: inherit;
  transition: transform 0.12s, box-shadow 0.12s;
}
.feature:hover {
  transform: translate(-2px, -3px);
  box-shadow: var(--shadow), var(--glow) color-mix(in srgb, var(--primary) 30%, transparent);
}
.fcontent {
  padding: 24px 26px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
}
.fkick {
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--primary);
  font-weight: 500;
}
.fcontent h2 {
  font-size: clamp(24px, 3vw, 30px);
  font-weight: 800;
  margin: 8px 0 8px;
  letter-spacing: -0.02em;
}
.fcontent p {
  font-size: 15px;
  color: var(--ink-soft);
  line-height: 1.45;
  margin-bottom: 16px;
  max-width: 42ch;
}
.fart {
  position: relative;
  min-height: 150px;
}
.fart :deep(.cover) {
  height: 100% !important;
  border-bottom: none;
  border-left: var(--bd) solid var(--line);
}
.card-desc {
  font-size: 14px;
  color: var(--ink-soft);
  line-height: 1.5;
  margin: 0 0 12px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.card-by {
  margin: 0 0 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-soft);
}
.card-cta {
  display: inline-block;
  margin-top: 4px;
  color: var(--primary);
  font-weight: 800;
  font-size: 14px;
}
.explore-link {
  color: var(--primary);
  font-weight: 700;
}
.empty {
  color: var(--ink-soft);
  padding: 16px 0 28px;
}
@media (max-width: 860px) {
  .library-page .feature {
    grid-template-columns: 1fr;
  }
  .library-page .fart {
    min-height: 180px;
    order: -1;
  }
  .library-page .fart :deep(.cover) {
    border-left: none;
    border-bottom: var(--bd) solid var(--line);
  }
}
@media (max-width: 560px) {
  .library-page .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .library-page .grid .card-body {
    padding: 12px;
  }
  .library-page .grid .card {
    min-width: 0;
  }
  .library-page .grid .card-title {
    font-size: 14px;
    line-height: 1.2;
  }
  .library-page .grid .card-desc {
    font-size: 12px;
  }
  .library-page .fcontent {
    padding: 20px;
  }
  .library-page .fcontent h2 {
    font-size: clamp(32px, 9vw, 42px);
  }
}
</style>
