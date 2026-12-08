<script setup lang="ts">
import { QrCode } from '@doot-games/ui'

withDefaults(defineProps<{ code: string; joinUrl: string; gameName?: string; compact?: boolean }>(), {
  gameName: 'Game Night',
  compact: false,
})
</script>

<template>
  <aside class="join-card" :class="{ compact }" aria-label="Invite players to this Game Night">
    <div class="join-copy">
      <span class="join-eyebrow">PHONE JOINING</span>
      <h2>{{ gameName }}</h2>
      <p>Scan with your phone camera, or visit the address below and enter this room code.</p>
      <strong class="join-code">{{ code }}</strong>
      <span class="join-url">{{ joinUrl }}</span>
    </div>
    <QrCode class="join-qr" :value="joinUrl" :size="compact ? 112 : 138" />
  </aside>
</template>

<style scoped>
.join-card{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:18px 20px;border:1px solid #34484b;border-radius:14px;background:linear-gradient(140deg,#172b2d,#172126 72%);color:#f2f3ef}.join-copy{min-width:0}.join-eyebrow{color:#20d6cd;font:700 9px var(--font-mono,monospace);letter-spacing:.17em}.join-card h2{margin:6px 0;font:800 19px/1.15 Inter,ui-sans-serif,system-ui,sans-serif;letter-spacing:-.025em}.join-card p{max-width:34ch;margin:0;color:#aab8ba;font-size:12px;line-height:1.45}.join-code{display:block;margin-top:11px;color:#ffbf4e;font:800 19px var(--font-mono,monospace);letter-spacing:.18em}.join-url{display:block;margin-top:4px;overflow-wrap:anywhere;color:#86979a;font:500 9px var(--font-mono,monospace)}.join-qr{flex:none;padding:7px;border-radius:9px;background:#fff}.compact{padding:14px 16px}.compact .join-qr{padding:5px}.compact h2{font-size:16px}
@media(max-width:760px){.join-card{gap:12px;padding:14px}.join-card p{max-width:25ch;font-size:11px}.join-qr{width:108px;height:108px}.join-url{font-size:8px}}
</style>
