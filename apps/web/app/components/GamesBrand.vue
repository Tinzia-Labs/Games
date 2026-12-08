<script setup lang="ts">
withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })
</script>

<template>
  <span class="games-brand" :class="{ compact }" :aria-label="compact ? 'Games' : 'Games by Tinzia-Labs'">
    <svg class="brand-mark" viewBox="0 0 48 36" fill="none" aria-hidden="true">
      <path d="M23 7H12.5c-3.2 0-5.9 2.3-6.5 5.4l-2.2 10.8c-.8 4 3.9 6.8 7 4.1l5.2-4.6H23" stroke="#19C2AE" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M25 7h10.5c3.2 0 5.9 2.3 6.5 5.4l2.2 10.8c.8 4-3.9 6.8-7 4.1L32 23.4h-7" stroke="#FFB23F" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M13 13v6m-3-3h6" stroke="#19C2AE" stroke-width="2.4" stroke-linecap="round" />
      <circle cx="34" cy="14" r="1.8" fill="#FFB23F" />
      <circle cx="38" cy="18" r="1.8" fill="#FFB23F" />
    </svg>
    <span class="brand-copy"><strong>Games</strong><small>by Tinzia-Labs</small></span>
  </span>
</template>

<style scoped>
.games-brand{display:inline-flex;align-items:center;gap:10px;color:#f5f7f8;white-space:nowrap}.brand-mark{width:42px;height:34px;flex:none}.brand-copy{display:grid;line-height:1}.brand-copy strong{font:800 25px/1 system-ui,sans-serif;letter-spacing:-.045em}.brand-copy small{margin-top:4px;color:#a1aeb6;font:600 9px/1 system-ui,sans-serif;letter-spacing:.07em;text-transform:uppercase}.games-brand.compact{gap:6px}.games-brand.compact .brand-mark{width:34px;height:28px}.games-brand.compact .brand-copy strong{font-size:19px}.games-brand.compact .brand-copy small{display:none}
</style>
