<template>
  <footer class="games-footer">
    <div class="footer-main">
      <div class="footer-brand"><GamesBrand /><p>Good games. Great company.</p></div>
      <nav aria-label="Play"><h2>Play</h2><NuxtLink to="/explore">Library</NuxtLink><NuxtLink to="/explore">Browse games</NuxtLink><NuxtLink to="/decks">Question decks</NuxtLink></nav>
      <nav aria-label="Create"><h2>Create</h2><NuxtLink to="/editor/custom">Game Builder</NuxtLink><NuxtLink to="/create">Game types</NuxtLink><a href="https://github.com/Tinzia-Labs/Games/blob/main/docs/external-plugins.md">Connect a plugin</a></nav>
      <nav aria-label="About"><h2>About</h2><NuxtLink to="/about">About / Open Source</NuxtLink><a href="https://github.com/Tinzia-Labs/Games">Source</a><a href="https://github.com/Tinzia-Labs/Games/issues">Issues</a></nav>
      <nav aria-label="Support"><h2>Support</h2><NuxtLink to="/support">Support Games</NuxtLink><NuxtLink to="/privacy">Privacy</NuxtLink><NuxtLink to="/terms">Terms</NuxtLink></nav>
    </div>
    <div class="footer-note"><span>Games by Tinzia-Labs</span><span>Built on Doot Games · <NuxtLink to="/about#upstream">Upstream credits</NuxtLink></span><a href="https://github.com/Tinzia-Labs/Games/releases">Releases</a></div>
  </footer>
</template>

<script setup lang="ts">
import GamesBrand from './GamesBrand.vue'
</script>

<style scoped>
.games-footer{padding:34px max(26px,calc((100vw - 1240px)/2));background:#14171B;color:#F3F0EA;border-top:1px solid #3A444F}.footer-main{display:grid;grid-template-columns:2fr repeat(4,1fr);gap:22px}.footer-brand p{color:#B7BEC7;font-size:13px}.games-footer nav{display:grid;align-content:start;gap:9px}.games-footer h2{margin:0 0 3px;color:#19C2AE;font:800 11px/1.2 system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase}.games-footer nav a,.footer-note a{color:#B7BEC7;font:500 12px/1.5 system-ui,sans-serif}.games-footer a:hover{color:#FFB23F}.footer-note{display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-top:28px;padding-top:15px;border-top:1px solid #3A444F;color:#8A939E;font:500 11px/1.4 system-ui,sans-serif}@media(max-width:800px){.footer-main{grid-template-columns:repeat(2,minmax(0,1fr))}.footer-brand{grid-column:1/-1}}@media(max-width:520px){.games-footer{padding:26px 16px}.footer-main{gap:20px 12px}}
</style>
