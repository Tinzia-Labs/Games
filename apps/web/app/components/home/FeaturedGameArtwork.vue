<script setup lang="ts">
const props = defineProps<{ gameId: string }>()
const artworkTitles: Record<string, string> = {
  'smack-attack': 'TRIVIA TAKEDOWN',
  votebox: 'VOTEBOX',
  bingo: 'BINGO!',
  'retro-arcade': 'RETRO ARCADE',
  'circuit-cypher': 'CIRCUIT CYPHER',
  'quiz-or-die': 'QUIZ OR DIE',
  'quip-clash': 'QUIP CLASH',
}
const artworkTitle = computed(() => artworkTitles[props.gameId] ?? props.gameId.toUpperCase())
</script>

<template>
  <div class="art" :class="`art-${gameId}`" aria-hidden="true">
    <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="ttd-sweep" x1="30" y1="20" x2="550" y2="350" gradientUnits="userSpaceOnUse"><stop stop-color="#0D8E8C"/><stop offset=".55" stop-color="#132329"/><stop offset="1" stop-color="#101518"/></linearGradient>
        <linearGradient id="vote-sweep" x1="95" y1="24" x2="570" y2="320" gradientUnits="userSpaceOnUse"><stop stop-color="#0D8078"/><stop offset="1" stop-color="#16262C"/></linearGradient>
        <linearGradient id="bingo-sweep" x1="72" y1="20" x2="585" y2="336" gradientUnits="userSpaceOnUse"><stop stop-color="#9C392A"/><stop offset=".55" stop-color="#4C1E24"/><stop offset="1" stop-color="#17181D"/></linearGradient>
        <linearGradient id="arcade-sweep" x1="40" y1="28" x2="585" y2="345" gradientUnits="userSpaceOnUse"><stop stop-color="#135678"/><stop offset=".55" stop-color="#1D2353"/><stop offset="1" stop-color="#111720"/></linearGradient>
        <linearGradient id="cypher-sweep" x1="70" y1="20" x2="564" y2="350" gradientUnits="userSpaceOnUse"><stop stop-color="#884619"/><stop offset=".5" stop-color="#24202A"/><stop offset="1" stop-color="#12272A"/></linearGradient>
        <linearGradient id="quiz-sweep" x1="38" y1="10" x2="580" y2="350" gradientUnits="userSpaceOnUse"><stop stop-color="#8F3026"/><stop offset=".45" stop-color="#3B1D25"/><stop offset="1" stop-color="#13171A"/></linearGradient>
        <linearGradient id="quip-sweep" x1="42" y1="14" x2="580" y2="345" gradientUnits="userSpaceOnUse"><stop stop-color="#79512A"/><stop offset=".47" stop-color="#28463D"/><stop offset="1" stop-color="#172026"/></linearGradient>
        <linearGradient id="art-fade" x1="320" y1="190" x2="320" y2="360" gradientUnits="userSpaceOnUse"><stop stop-color="#101518" stop-opacity="0"/><stop offset=".58" stop-color="#101518" stop-opacity=".66"/><stop offset="1" stop-color="#101518" stop-opacity=".96"/></linearGradient>
      </defs>
      <rect width="640" height="360" :fill="`url(#${gameId === 'smack-attack' ? 'ttd' : gameId === 'votebox' ? 'vote' : gameId}-sweep)`"/>
      <template v-if="gameId === 'smack-attack'">
        <path d="M60 0 212 0 105 226H0L60 0Zm376 0h104L640 234H520L436 0Z" fill="#20D6CD" fill-opacity=".14"/>
        <path d="M0 262h640M82 252h476" stroke="#FFB83D" stroke-opacity=".7" stroke-width="2"/>
        <rect x="178" y="28" width="284" height="132" rx="15" fill="#111B1F" stroke="#FFB83D" stroke-width="3"/>
        <rect x="191" y="41" width="258" height="95" rx="9" fill="#163437" stroke="#20D6CD" stroke-opacity=".55" stroke-width="2"/>
        <path d="M207 56h226M207 119h226" stroke="#72EEE5" stroke-opacity=".22" stroke-width="2"/>
        <text x="320" y="73" text-anchor="middle" fill="#FFCF72" font-size="12" font-weight="800" letter-spacing="3">QUESTION 01</text>
        <circle cx="320" cy="101" r="18" fill="#20D6CD" fill-opacity=".2" stroke="#20D6CD" stroke-width="2"/><path d="m316 91 15 10-15 10V91Z" fill="#F5F7F8"/>
        <path d="M136 221h116v49H136zM388 221h116v49H388z" fill="#17242A" stroke="#20D6CD" stroke-width="3"/><path d="M150 221v-43h89v43m161 0v-61h89v61" fill="#15242A" stroke="#20D6CD" stroke-width="3"/>
        <path d="M290 184v-51c0-9 13-10 13 0v28-43c0-10 14-10 14 0v43-36c0-10 14-10 14 0v39-20c0-10 15-10 14 1l-7 36c-2 12-11 20-23 20h-10c-9 0-15-7-15-17Z" fill="#F5F7F8" stroke="#20D6CD" stroke-width="4" stroke-linejoin="round"/>
        <path d="M301 177h24m-21 11h16" stroke="#95A7A5" stroke-width="3" stroke-linecap="round"/>
        <path d="m280 197-12 11m92-11 12 11m-53 2v13m-28-4-9 9m66-9 9 9" stroke="#FFB83D" stroke-width="4" stroke-linecap="round"/>
        <path d="M110 70h18m-9-9v18m402 38h18m-9-9v18" stroke="#FFB83D" stroke-width="4" stroke-linecap="round"/>
      </template>
      <template v-else-if="gameId === 'votebox'">
        <path d="m226 103 133-47 137 49-136 49-134-51Z" fill="#38D9C7" stroke="#8CF6E9" stroke-width="4"/><path d="M226 103v133l134 70V154l-134-51Z" fill="#087D79" stroke="#4FE8D8" stroke-width="4"/><path d="M360 154v152l136-70V105l-136 49Z" fill="#11645F" stroke="#4FE8D8" stroke-width="4"/><path d="m302 89 91-31 43 16-90 32-44-17Z" fill="#101518" stroke="#FFB83D" stroke-width="4"/><path d="m368 89 15 14 31-34" stroke="#FFB83D" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="158" cy="132" r="8" fill="#FFB83D"/><circle cx="533" cy="192" r="11" fill="#20D6CD"/><path d="m158 90 5 10 11 2-8 8 2 11-10-6-10 6 3-11-8-8 11-2 4-10Z" fill="#FFB83D"/>
      </template>
      <template v-else-if="gameId === 'bingo'">
        <circle cx="432" cy="133" r="89" fill="#E85A4A" stroke="#FFBC93" stroke-width="7"/><circle cx="432" cy="133" r="67" fill="#F5F7F8"/><text x="432" y="119" text-anchor="middle" fill="#B9342A" font-size="28" font-weight="900">B</text><text x="432" y="158" text-anchor="middle" fill="#172026" font-size="42" font-weight="900">12</text>
        <rect x="124" y="66" width="216" height="172" rx="16" fill="#F6EFD9" stroke="#FFB83D" stroke-width="6" transform="rotate(-7 124 66)"/><g transform="rotate(-7 124 66)" fill="#173235"><path d="M145 104h32v26h-32zm48 0h32v26h-32zm48 0h32v26h-32zm48 0h32v26h-32zM145 144h32v26h-32zm48 0h32v26h-32zm48 0h32v26h-32zm48 0h32v26h-32zM145 184h32v26h-32zm48 0h32v26h-32zm48 0h32v26h-32zm48 0h32v26h-32z"/></g><circle cx="242" cy="156" r="22" fill="#20D6CD"/><path d="m231 156 8 8 15-18" stroke="#101518" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      </template>
      <template v-else-if="gameId === 'retro-arcade'">
        <path d="M0 255 320 120l320 135v105H0V255Z" fill="#20D6CD" fill-opacity=".12"/><path d="M0 290h640M76 360l151-144m58 144 36-148m84 148-39-148m154 148L415 216M0 326h640" stroke="#56D7F1" stroke-opacity=".42" stroke-width="3"/>
        <rect x="228" y="54" width="184" height="183" rx="16" fill="#161D2A" stroke="#57DDF4" stroke-width="6"/><rect x="248" y="74" width="144" height="117" rx="7" fill="#10252B"/><path d="M277 112h22v18h-22zm43-20h22v18h-22zm43 20h22v18h-22zm-65 39h22v18h-22zm43 0h22v18h-22z" fill="#62E6D1"/><path d="M285 237v38m70-38v38m-70 0h70" stroke="#FFB83D" stroke-width="7" stroke-linecap="round"/><path d="M289 53V31m62 22V31m-31 0V15" stroke="#FFB83D" stroke-width="4"/>
      </template>
      <template v-else-if="gameId === 'circuit-cypher'">
        <path d="M0 251 86 193l90 58v109H0V251Zm464 0 90-58 86 58v109H464V251Z" fill="#FFB83D" fill-opacity=".13"/><path d="M104 246c46-80 92-80 138 0m156 0c46-80 92-80 138 0" stroke="#20D6CD" stroke-width="5" stroke-linecap="round"/><rect x="268" y="82" width="104" height="119" rx="24" fill="#223139" stroke="#FFB83D" stroke-width="5"/><circle cx="299" cy="128" r="10" fill="#20D6CD"/><circle cx="340" cy="128" r="10" fill="#FFB83D"/><path d="M297 166h44m-21-58V69" stroke="#F5F7F8" stroke-width="5" stroke-linecap="round"/><path d="M320 49v-21m-24 26-10-17m58 17 11-17" stroke="#20D6CD" stroke-width="4" stroke-linecap="round"/><path d="M122 79h80m-58 17h58m316-17h-80m58 17h-58" stroke="#FFB83D" stroke-width="4" stroke-linecap="round"/>
      </template>
      <template v-else-if="gameId === 'quiz-or-die'">
        <path d="M0 0h90v360H0m640 0h-90V0h90" fill="#891F22" fill-opacity=".72"/><path d="M75 0c56 69 42 216 0 360m490-360c-56 69-42 216 0 360" fill="#D94D32" fill-opacity=".24"/><rect x="216" y="85" width="208" height="164" rx="18" fill="#202A2D" stroke="#FFB83D" stroke-width="5"/><path d="M246 116h148m-148 27h105m-105 27h131" stroke="#F5F7F8" stroke-opacity=".72" stroke-width="6" stroke-linecap="round"/><circle cx="320" cy="222" r="22" fill="#E85A4A" stroke="#FFB83D" stroke-width="5"/><path d="m286 269 34 27 34-27" fill="#FFB83D"/><path d="m143 95 7 12 13 2-9 9 2 13-13-7-12 7 2-13-9-9 13-2 6-12Z" fill="#FFB83D"/>
      </template>
      <template v-else>
        <path d="M117 83h200a28 28 0 0 1 28 28v83a28 28 0 0 1-28 28H117a28 28 0 0 1-28-28v-83a28 28 0 0 1 28-28Z" fill="#F5F0DE" stroke="#FFB83D" stroke-width="5" transform="rotate(-7 217 152)"/><path d="M325 140h200a28 28 0 0 1 28 28v83a28 28 0 0 1-28 28H325a28 28 0 0 1-28-28v-83a28 28 0 0 1 28-28Z" fill="#EAF5EF" stroke="#20D6CD" stroke-width="5" transform="rotate(7 425 200)"/><path d="M153 131h100m-100 29h70m-70 29h112" stroke="#22413D" stroke-width="8" stroke-linecap="round" transform="rotate(-7 207 160)"/><path d="M359 183h108m-108 30h78" stroke="#24413D" stroke-width="8" stroke-linecap="round" transform="rotate(7 413 198)"/><path d="m310 84 10 21 23 3-17 16 4 24-20-12-21 12 5-24-17-16 23-3 10-21Z" fill="#FFB83D"/>
      </template>
      <rect y="180" width="640" height="180" fill="url(#art-fade)"/>
      <g class="title-lockup">
        <rect x="20" y="274" width="600" height="72" rx="12" fill="#101518" fill-opacity=".68"/>
        <path d="M38 286h4v48h-4z" fill="#20D6CD"/>
        <text x="57" y="324" class="art-title">{{ artworkTitle }}</text>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.art{position:relative;aspect-ratio:16/9;overflow:hidden;background:#182027}.art svg{display:block;width:100%;height:100%;transition:transform .4s cubic-bezier(.2,.75,.2,1)}.art-trivia,.art-smack-attack{background:#0e2229}.art-votebox{background:#123a39}.art-bingo{background:#422126}.art-retro-arcade{background:#172336}.art-circuit-cypher{background:#20272b}.art-quiz-or-die{background:#321e23}.art-quip-clash{background:#1c352e}
.title-lockup{pointer-events:none}.art-title{fill:#f5f7f8;font:950 38px Inter,ui-sans-serif,system-ui,sans-serif;letter-spacing:1.2px}
</style>
