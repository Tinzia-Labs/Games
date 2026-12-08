<script setup lang="ts">
import { DootLogo } from '@doot-games/ui'
</script>

<template>
  <main>
    <div class="wrap support">
      <div class="hero">
        <DootLogo :size="64" />
        <span class="kicker">About</span>
        <h1>Games by <span class="hl">Tinzia-Labs</span></h1>
        <p class="lead">
          Party games for the living room: put a game on the TV, everyone joins from their
          phone with a short code. No app to install and no account needed to play.
        </p>
        <p class="lead">
          This site runs privately on our own hardware. Source, issues and roadmap live on
          GitHub.
        </p>
        <div class="cta">
          <a class="btn btn-primary btn-lg" href="https://github.com/Tinzia-Labs/Games" target="_blank" rel="noopener">Source on GitHub</a>
          <a class="btn btn-ghost btn-lg" href="https://github.com/Tinzia-Labs/Games/issues" target="_blank" rel="noopener">Report an issue</a>
        </div>
        <p class="madeby">
          Built on the open-source
          <a href="https://github.com/virgilvox/doot-games" target="_blank" rel="noopener" class="hl-link">Doot Games</a>
          platform (MIT licence) by <b>Moheeb Zara</b> and <b>Danielle Marie Pereira</b> at
          <a href="https://hack.build" target="_blank" rel="noopener" class="hl-link">hack.build</a>.
          You can support the original creators on
          <a href="https://ko-fi.com/hackbuild" target="_blank" rel="noopener" class="hl-link">Ko-fi</a> or
          <a href="https://patreon.com/HackBuild" target="_blank" rel="noopener" class="hl-link">Patreon</a>.
        </p>
        <NuxtLink to="/explore" class="back">&larr; Back to the games</NuxtLink>
      </div>
    </div>
  </main>
</template>

<style scoped>
.support {
  display: grid;
  place-items: center;
  min-height: 70vh;
  padding: 40px 24px;
}
.hero {
  max-width: 620px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}
.kicker {
  margin-top: 8px;
}
.hero h1 {
  font-size: clamp(34px, 6vw, 52px);
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.05;
}
.hl {
  color: var(--primary);
}
.lead {
  font-size: 17px;
  line-height: 1.6;
  color: var(--ink-soft);
  max-width: 56ch;
}
.cta {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  justify-content: center;
  margin: 10px 0 6px;
}
.madeby {
  font-size: 15px;
  color: var(--ink-soft);
  line-height: 1.6;
  margin-top: 8px;
}
.madeby b {
  color: var(--ink);
}
.hl-link {
  color: var(--primary);
  font-weight: 700;
}
.back {
  margin-top: 16px;
  color: var(--ink-soft);
  font-weight: 700;
}
</style>
