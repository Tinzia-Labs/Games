<script setup lang="ts">
withDefaults(defineProps<{ kind: 'quick-play' | 'library' | 'join' | 'builder' }>(), { kind: 'quick-play' })
</script>

<template>
  <svg class="action-art" viewBox="0 0 160 132" fill="none" aria-hidden="true">
    <template v-if="kind === 'quick-play'">
      <circle cx="78" cy="66" r="47" fill="#20D6CD" fill-opacity=".10" stroke="#20D6CD" stroke-opacity=".36" stroke-width="2" />
      <circle cx="78" cy="66" r="34" fill="url(#quick-disc)" stroke="#7AF3EC" stroke-width="2" />
      <path d="M71 48c0-3 3.3-4.8 5.8-3.1l25 17c2.3 1.6 2.3 5 0 6.6l-25 17c-2.5 1.7-5.8-.1-5.8-3.1V48Z" fill="#F5F7F8" />
      <path d="m120 34 5 9 10 2-8 7 1 10-8-5-9 4 3-10-6-7 10 .4 2-10Z" fill="#FFB83D" />
      <path d="m32 36 3 6 7 1-5 5 1 7-6-3-6 3 2-7-5-5 7-.5 2-6Z" fill="#FFB83D" />
      <defs><linearGradient id="quick-disc" x1="50" y1="31" x2="104" y2="100" gradientUnits="userSpaceOnUse"><stop stop-color="#2CE5DC"/><stop offset="1" stop-color="#087C7B"/></linearGradient></defs>
    </template>
    <template v-else-if="kind === 'library'">
      <path d="m38 36 52-12 39 15-53 14-38-17Z" fill="#FFB83D" fill-opacity=".28" stroke="#FFB83D" stroke-width="2"/>
      <path d="M38 36v52l38 21V53L38 36Z" fill="#B96E1D" stroke="#FFD477" stroke-width="2"/>
      <path d="M76 53v56l53-16V39L76 53Z" fill="#FFB83D" stroke="#FFE2A2" stroke-width="2"/>
      <rect x="88" y="51" width="30" height="24" rx="5" fill="#222B32" transform="rotate(-14 88 51)"/>
      <path d="M97 61v8m-4-4h8m14 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm-6 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" stroke="#FFB83D" stroke-width="2.5" stroke-linecap="round"/>
      <path d="m26 77 20 11m91-48 7-8m-4 23 9 1" stroke="#FFB83D" stroke-width="3" stroke-linecap="round"/>
    </template>
    <template v-else-if="kind === 'join'">
      <rect x="48" y="10" width="62" height="111" rx="14" fill="#101518" stroke="#20D6CD" stroke-width="4" transform="rotate(7 48 10)"/>
      <rect x="58" y="27" width="42" height="68" rx="7" fill="#17292D" stroke="#4CEBE3" stroke-opacity=".6"/>
      <path d="M69 39h8v8h-8zm15 0h8v8h-8zm-15 15h8v8h-8zm15 0h8v8h-8zm-15 15h8v8h-8zm15 15h8v8h-8z" fill="#20D6CD"/>
      <path d="m124 26 4 8 9 2-7 6 1 9-7-4-8 4 2-9-6-6 9-.5 3-9Z" fill="#FFB83D"/>
      <circle cx="80" cy="107" r="4" fill="#20D6CD"/><path d="M25 46c8-9 17-9 24 0M19 33c12-14 25-15 38-4" stroke="#20D6CD" stroke-width="3" stroke-linecap="round"/>
    </template>
    <template v-else>
      <path d="M46 38c-12 0-20 10-23 26l-5 29c-2 10 10 16 18 9l17-17h49l17 17c8 7 20 1 18-9l-5-29c-3-16-11-26-23-26H46Z" fill="#25343A" stroke="#FFB83D" stroke-width="4"/>
      <path d="M48 55v20m-10-10h20" stroke="#20D6CD" stroke-width="6" stroke-linecap="round"/>
      <circle cx="103" cy="60" r="4" fill="#FFB83D"/><circle cx="116" cy="72" r="4" fill="#20D6CD"/><circle cx="103" cy="84" r="4" fill="#FFB83D"/>
      <path d="m74 30 7-12 7 12m-7-12v22m-30 75 10-10h26l10 10" stroke="#20D6CD" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="m132 27 4 8 9 2-7 6 1 9-7-4-8 4 2-9-6-6 9-.5 3-9Z" fill="#FFB83D"/>
    </template>
  </svg>
</template>

<style scoped>
.action-art{display:block;width:clamp(84px,8vw,120px);height:auto;filter:drop-shadow(0 9px 12px #0007)}
</style>
