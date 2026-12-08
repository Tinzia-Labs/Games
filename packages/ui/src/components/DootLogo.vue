<script setup lang="ts">
/**
 * The Games by Tinzia-Labs mark (a teal tile with a "T" and an amber spark)
 * plus the "Tinzia Games" wordmark. The component name is kept for the
 * upstream API; only the artwork and text are rebranded.
 */
withDefaults(defineProps<{ size?: number; word?: boolean }>(), { size: 42, word: true })
</script>

<template>
  <span class="dlogo">
    <span class="mark" :style="{ width: `${size}px`, height: `${size}px` }">
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
        <path d="M6 7.2h12" stroke="var(--primary-ink)" stroke-width="2.8" stroke-linecap="round" />
        <path d="M12 7.6v10" stroke="var(--primary-ink)" stroke-width="2.8" stroke-linecap="round" />
        <circle class="spark" cx="18.2" cy="16.6" r="2.3" fill="var(--c1)" />
      </svg>
    </span>
    <span v-if="word" class="word" aria-hidden="true">Tinzia<span class="sub">games</span></span>
    <span class="sr-only">Tinzia Games</span>
  </span>
</template>

<style scoped>
.dlogo {
  display: inline-flex;
  align-items: center;
  gap: 11px;
}
.mark {
  border-radius: 28%;
  background: linear-gradient(140deg, color-mix(in srgb, var(--primary) 82%, #fff), var(--primary));
  border: var(--bd) solid color-mix(in srgb, var(--primary) 60%, var(--line));
  box-shadow: var(--shadow-sm), var(--glow) color-mix(in srgb, var(--primary) 50%, transparent);
  display: grid;
  place-items: center;
}
.mark svg {
  width: 66%;
  height: 66%;
}
@media (prefers-reduced-motion: no-preference) {
  .spark {
    transform-origin: 18.2px 16.6px;
    animation: tz-spark 3.2s ease-in-out infinite;
  }
}
@keyframes tz-spark {
  0%,
  80%,
  100% {
    transform: scale(1);
  }
  88% {
    transform: scale(1.35);
  }
}
.word {
  font-family: var(--font-display);
  font-weight: 800;
  font-size: 28px;
  letter-spacing: -0.02em;
  color: var(--ink);
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  white-space: nowrap;
}
.sub {
  font-weight: 700;
  font-size: 0.62em;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--c1);
}
</style>
