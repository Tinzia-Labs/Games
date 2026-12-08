<script setup lang="ts">
useDootSeo({
  title: 'About / Open Source · Games by Tinzia-Labs',
  description: 'Games by Tinzia-Labs is an open-source party-game platform. Read the source and upstream credits.',
})
</script>

<template>
  <main class="about-page">
    <section class="about-wrap">
      <p class="eyebrow">GAMES BY TINZIA-LABS</p>
      <h1>Good games.<br /><span>Great company.</span></h1>
      <p class="lead">Games is an open-source party-game platform for shared screens and phones. Browse, host and build games for your next game night.</p>
      <div class="about-links"><a href="https://github.com/Tinzia-Labs/Games">View the source <b>↗</b></a><a href="https://github.com/Tinzia-Labs/Games/issues">Report an issue <b>↗</b></a><a href="https://github.com/Tinzia-Labs/Games/releases">Browse releases <b>↗</b></a></div>
      <section id="upstream" class="credit-card">
        <p class="eyebrow">UPSTREAM FOUNDATION</p>
        <h2>Doot Games</h2>
        <p>This project builds on <a href="https://github.com/virgilvox/doot-games">Doot Games</a>, an open-source party-game platform by its original contributors. The repository retains the upstream MIT license and required copyright notices; see the <a href="https://github.com/Tinzia-Labs/Games/blob/main/LICENSE">license in this source repository</a>.</p>
        <p>Some internal package names, APIs and compatibility identifiers still use the upstream project name. They remain in place to protect existing code and data while public branding changes.</p>
      </section>
      <p class="tagline">Made for living rooms, classrooms, bars, and anywhere friends gather.</p>
    </section>
  </main>
</template>

<style scoped>
.about-page{min-height:70vh;padding:58px 24px 80px;background:#14171B;color:#F3F0EA}.about-wrap{max-width:900px;margin:auto}.eyebrow{color:#19C2AE;font:700 11px/1.4 var(--font-mono,monospace);letter-spacing:.2em}.about-page h1{margin:16px 0;font:800 clamp(42px,7vw,78px)/.98 var(--font-display,system-ui);letter-spacing:-.045em}.about-page h1 span{color:#FFB23F}.lead{max-width:60ch;color:#B7BEC7;font-size:19px;line-height:1.6}.about-links{display:flex;flex-wrap:wrap;gap:10px;margin:28px 0 42px}.about-links a{padding:12px 16px;border:1px solid #3A444F;border-radius:9px;background:#1A1E23;color:#F3F0EA;font-weight:800}.about-links b{color:#19C2AE}.credit-card{padding:24px;border:1px solid #3A444F;border-radius:14px;background:#1A1E23}.credit-card h2{margin:8px 0 12px;font-size:28px}.credit-card p:not(.eyebrow){max-width:75ch;color:#B7BEC7;line-height:1.7}.credit-card a{color:#19C2AE;text-decoration:underline;text-underline-offset:3px}.tagline{margin-top:30px;color:#B7BEC7}
</style>
