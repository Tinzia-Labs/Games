<script setup lang="ts">
withDefaults(defineProps<{ state?: 'classic' | 'retro' | 'finale'; talking?: boolean; reaction?: 'idle' | 'smack' | 'win'; expression?: 'confident' | 'annoyed' | 'laughing' | 'shocked' | 'smug'; subtitle?: string }>(), { state: 'classic', talking: false, reaction: 'idle', expression: 'confident', subtitle: '' })
</script>

<template>
  <figure class="mack" :class="[`mack-${state}`, `react-${reaction}`, `face-${expression}`, { talking }]" aria-label="Mack, your game-show host">
    <div class="stage-light" />
    <div class="head"><span class="hair" /><span v-if="state === 'finale'" class="glasses" /><span class="eyes"><i /><i /></span><span class="brows" /><span class="nose" /><span class="moustache">〰</span><span class="mouth">▰</span></div>
    <span class="arm arm-left" /><span class="arm arm-right" /><div class="collar" /><div class="jacket"><span class="lapel left" /><span class="lapel right" /><span class="tie" /><span class="pocket" /></div>
    <figcaption v-if="subtitle" class="subtitle" aria-live="polite">{{ subtitle }}</figcaption>
  </figure>
</template>

<style scoped>
.mack { --suit: #252237; --accent: #f1ad40; position: relative; isolation: isolate; width: 142px; height: 200px; margin: 0 auto; animation: idle 3.8s ease-in-out infinite; }
.mack-retro { --suit: #423985; --accent: #ff49bb; filter: saturate(1.4); }
.mack-finale { --suit: #c62068; --accent: #fff0a5; width: 176px; height: 238px; }
.stage-light { position: absolute; z-index: -1; inset: 0 0 26px; border-radius: 50%; background: radial-gradient(ellipse, color-mix(in srgb, var(--accent) 26%, transparent), transparent 68%); }
.head { position: absolute; z-index: 2; top: 23px; left: 35px; width: 72px; height: 80px; border: 3px solid #59372a; border-radius: 45% 45% 48% 48%; background: #e9b78a; box-shadow: inset -7px -5px #c68e69; }
.hair { position: absolute; top: -12px; left: -3px; width: 72px; height: 30px; border-radius: 38px 38px 8px 8px; background: #37251f; border-bottom: 5px solid #6c4331; }
.eyes { position:absolute;top:29px;left:17px;display:flex;gap:14px }.eyes i{width:7px;height:9px;border-radius:50%;background:#26212a;animation:blink 4.2s infinite}.eyes i:nth-child(2){animation-delay:.08s}.brows{position:absolute;top:21px;left:15px;width:43px;height:4px;border-top:3px solid #37251f;transform:rotate(-3deg)}
.nose { position: absolute; top: 39px; left: 32px; width: 10px; height: 13px; border-right: 2px solid #a76e53; border-bottom: 2px solid #a76e53; transform: rotate(35deg); }
.moustache { position: absolute; top: 49px; left: 13px; color: #37251f; font: 900 31px/20px Georgia,serif; transform: rotate(2deg); }
.mouth { position: absolute; top: 60px; left: 31px; color: #7f2e35; font: 800 12px/1 sans-serif; }
.talking .mouth { animation: speak .2s ease-in-out infinite alternate; }
.glasses { position: absolute; z-index: 3; inset: 25px auto auto 8px; width: 55px; height: 18px; border: 4px solid #15131b; border-radius: 5px; background: #2b2438; box-shadow: 29px 0 #2b2438, 27px 0 0 1px #15131b; }
.collar { position: absolute; top: 99px; left: 53px; width: 39px; height: 38px; background: #fff4df; clip-path: polygon(0 0,50% 22%,100% 0,83% 100%,50% 70%,18% 100%); }
.jacket { position: absolute; top: 115px; left: 18px; width: 105px; height: 80px; border: 3px solid #171520; border-radius: 26px 26px 8px 8px; background: var(--suit); }
.lapel { position: absolute; top: -10px; width: 33px; height: 52px; background: color-mix(in srgb, var(--accent) 70%, var(--suit)); clip-path: polygon(50% 0,100% 100%,0 48%); }
.lapel.left { left: 20px; transform: scaleX(-1); }.lapel.right { right: 20px; }
.tie { position: absolute; top: 13px; left: 44px; width: 15px; height: 42px; background: #de4364; clip-path: polygon(50% 0,100% 16%,70% 100%,50% 82%,30% 100%,0 16%); }
.pocket{position:absolute;right:12px;top:38px;width:20px;height:14px;border:2px solid var(--accent);border-top:0;transform:skew(-12deg)}.arm{position:absolute;z-index:1;top:125px;width:24px;height:68px;border:3px solid #171520;border-radius:18px;background:var(--suit);transform-origin:top center}.arm-left{left:10px;transform:rotate(17deg)}.arm-right{right:10px;transform:rotate(-17deg)}.react-win .arm-left{animation:wave .65s ease-in-out infinite alternate}.react-win .arm-right{animation:wave .65s ease-in-out infinite alternate-reverse}.react-smack .arm-right{animation:point .55s ease-in-out both}
.face-annoyed .brows{transform:rotate(9deg)}.face-annoyed .mouth{transform:scaleY(.5)}.face-laughing .mouth{height:12px;border-radius:0 0 18px 18px;background:#7f2e35;color:transparent;top:59px}.face-shocked .mouth{width:9px;height:14px;border-radius:50%;background:#7f2e35;color:transparent;top:59px;left:32px}.face-smug .mouth{transform:rotate(-12deg) scaleX(.8)}.face-smug .brows{transform:rotate(-10deg)}
.react-smack { animation: squash .62s cubic-bezier(.25,.8,.45,1) 1; }.react-win { animation: cheer .72s ease-in-out 2; }
.subtitle { position: absolute; top: 205px; left: 50%; width: max-content; max-width: 70vw; transform: translateX(-50%); padding: 7px 11px; border-radius: 8px; background: #171520; color: #fff; font: 700 12px/1.3 system-ui,sans-serif; text-align: center; }
@keyframes idle { 50% { translate: 0 -5px; } } @keyframes speak { to { transform: scaleY(.3); } } @keyframes blink{0%,46%,50%,100%{transform:scaleY(1)}48%{transform:scaleY(.12)}} @keyframes wave{to{transform:rotate(-55deg)}} @keyframes point{50%{transform:rotate(-75deg) translateY(-12px)}}
@keyframes squash { 35% { transform: scaleY(.5) scaleX(1.4) translateY(22px); } 70% { transform: scaleY(1.18) scaleX(.88) translateY(-9px); } }
@keyframes cheer { 50% { transform: rotate(10deg) translateY(-13px); } }
@media (prefers-reduced-motion: reduce) { .mack, .talking .mouth, .react-smack, .react-win { animation: none; } }
</style>
