<script setup lang="ts">
/**
 * Detail page for a built-in game type (a "Game From Doot" flagship, or a building-
 * block type). Mirrors the saved-game page at /g/[id], but for catalog entries: a
 * big cover, the description, and the actions, host it now on a big screen, or open
 * it in the editor to customize/remix. Clicking a discovery card lands here; the
 * card's own "Host now" affordance still skips straight to /host/<id>.
 */
import { gameCatalog } from '@doot-games/games/catalog'
import { getPlugin } from '@doot-games/games'
import { GameCover } from '@doot-games/ui'
import { computed } from 'vue'

const route = useRoute()
const id = computed(() => String(route.params.id))
const game = computed(() => gameCatalog.find((g) => g.id === id.value) ?? null)
const hostPath = computed(() => id.value === 'smack-attack' ? '/night/new' : `/host/${id.value}`)
const hostAction = computed(() => id.value === 'smack-attack' ? 'Start Game Night' : 'Host now')
if (!game.value) {
  throw createError({ statusCode: 404, statusMessage: 'Game not found' })
}
// Pool-driven games can be remixed with a creator's own content deck.
const canRemix = computed(() => !!getPlugin(id.value)?.contentPool)

useDootSeo({
  title: `${game.value?.name} · Games by Tinzia-Labs`,
  shareTitle: game.value?.name,
  description:
    game.value?.description ||
    `Play ${game.value?.name} on Games by Tinzia-Labs. Host it on a big screen, everyone joins from their phone.`,
  image: gameOgImage(null, game.value?.id),
  type: 'article',
})
</script>

<template>
  <main class="game-detail-page">
    <div class="wrap">
      <article v-if="game" class="detail">
        <div class="detail-copy">
          <span class="kicker">{{ game.flagship ? 'TINZIA ORIGINAL · READY TO PLAY' : 'GAME TYPE · MAKE IT YOURS' }}</span>
          <h1 class="detail-title">{{ game.name }}</h1>
          <p v-if="game.description" class="detail-desc">{{ game.description }}</p>
          <p v-if="game.id === 'smack-attack'" class="detail-note">
            The TV runs the show. Everyone plays from their phone. Mack stays off-camera and the Games server keeps score.
          </p>
          <p v-else class="detail-note">
            Put the game on a big screen and let phones act as controllers. Remix the rounds whenever you want a new twist.
          </p>
          <div class="detail-actions">
            <NuxtLink :to="hostPath" class="btn btn-primary btn-lg">{{ hostAction }} <span aria-hidden="true">→</span></NuxtLink>
            <RemixWithDeck v-if="canRemix" :plugin-id="game.id" :game-name="game.name" />
            <NuxtLink :to="`/editor/${game.id}`" class="btn btn-ghost btn-lg">Customize &amp; remix</NuxtLink>
            <NuxtLink to="/explore" class="detail-back">← All games</NuxtLink>
          </div>
        </div>
        <div class="detail-art">
          <div class="art-frame"><GameCover :title="game.name" :type="game.id" ratio="16 / 9" /></div>
          <div class="art-caption"><span>BUILT FOR THE BIG SCREEN</span><b>ROOM · {{ game.id === 'smack-attack' ? 'PHONES · TV' : 'PLAYERS · TV' }}</b></div>
        </div>
      </article>
    </div>
  </main>
</template>

<style scoped>
.game-detail-page{min-height:calc(100vh - 64px);padding:clamp(22px,5vw,64px) 0 54px;background:radial-gradient(ellipse at 82% 17%,#19413e66,transparent 38%),linear-gradient(180deg,#14171b,#181d21 68%,#14171b);color:#f3f0ea}.game-detail-page .wrap{max-width:1320px}.detail{display:grid;grid-template-columns:minmax(0,.92fr) minmax(0,1.08fr);align-items:center;gap:clamp(28px,5vw,78px);min-height:min(70vh,700px);padding:clamp(20px,4vw,52px);overflow:hidden;border:1px solid #34494b;border-radius:28px;background:linear-gradient(125deg,#1d282b,#1b2025 58%,#172023);box-shadow:0 30px 80px #0005}.detail-copy{position:relative;z-index:1;display:flex;flex-direction:column;align-items:flex-start;gap:16px}.detail-art{position:relative;min-width:0;padding:11px;border:1px solid #46615f;border-radius:22px;background:linear-gradient(145deg,#25353a,#101619);box-shadow:0 24px 55px #0007,0 0 55px #20d6cd12;transform:rotate(1.5deg);transition:transform .35s ease,border-color .35s ease}.detail:hover .detail-art{transform:rotate(0) scale(1.015);border-color:#20d6cd}.art-frame{overflow:hidden;border-radius:14px;background:#101518}.art-frame :deep(.art){width:100%;aspect-ratio:16/9}.art-frame :deep(svg){filter:saturate(1.04) contrast(1.04)}.art-caption{display:flex;justify-content:space-between;gap:10px;padding:12px 4px 1px;color:#9dacad;font:800 9px ui-monospace,monospace;letter-spacing:.1em}.art-caption b{color:#ffbd4a}.kicker {
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--primary);
  font-size: 11px;
  margin:0;
}
.detail-title {
  max-width:11ch;font-size:clamp(40px,6.5vw,76px);letter-spacing:-.055em;
  font-weight: 900;
  line-height: 1.04;
}
.detail-desc {
  max-width:40ch;font-size:clamp(18px,2.2vw,23px);color:#d3dcdb;
  line-height: 1.5;
}
.detail-note {
  max-width:48ch;padding-left:13px;border-left:3px solid #20d6cd;color:#abb7b9;font-size:15px;
  line-height: 1.5;
}
.detail-actions {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 9px;
}
.detail-actions :deep(.btn-primary),.detail-actions>.btn-primary{border:0;background:#ffb23f;color:#161a1c;font-weight:900;box-shadow:0 8px 24px #ffb23f2b}.detail-actions .btn-primary:hover{transform:translateY(-2px);filter:brightness(1.06)}.detail-actions .btn-ghost{border-color:#465459;background:#20282d;color:#eaf0ee}.detail-back{flex-basis:100%;margin-top:4px;color:#29d4c7;font-size:13px;font-weight:800;text-decoration:none}.detail-back:hover{text-decoration:underline}
@media(max-width:860px){.detail{grid-template-columns:1fr;min-height:0;gap:25px;padding:clamp(18px,5vw,30px)}.detail-art{grid-row:1;transform:none}.detail-copy{grid-row:2}.detail-title{font-size:clamp(38px,10vw,62px)}.detail-actions{width:100%}.detail-actions :deep(.btn){min-height:48px}.detail-actions .detail-back{margin-top:3px}}
@media(prefers-reduced-motion:reduce){.detail-art,.detail-actions .btn-primary{transition:none!important}.detail:hover .detail-art,.detail-actions .btn-primary:hover{transform:none}}
</style>
