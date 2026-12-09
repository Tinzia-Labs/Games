<script setup lang="ts">
withDefaults(defineProps<{ kind: 'quick-play' | 'library' | 'join' | 'builder' }>(), { kind: 'quick-play' })
const artId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
</script>

<template>
  <svg class="action-art" viewBox="0 0 220 172" fill="none" aria-hidden="true">
    <defs>
      <linearGradient :id="`play-face-${artId}`" x1="57" y1="32" x2="151" y2="139" gradientUnits="userSpaceOnUse"><stop stop-color="#52F2E7"/><stop offset=".53" stop-color="#14C6BE"/><stop offset="1" stop-color="#087C7B"/></linearGradient>
      <linearGradient :id="`gold-face-${artId}`" x1="50" y1="34" x2="166" y2="151" gradientUnits="userSpaceOnUse"><stop stop-color="#FFE3A1"/><stop offset=".5" stop-color="#FFB83D"/><stop offset="1" stop-color="#B8701A"/></linearGradient>
      <linearGradient :id="`phone-face-${artId}`" x1="72" y1="13" x2="148" y2="155" gradientUnits="userSpaceOnUse"><stop stop-color="#35464B"/><stop offset="1" stop-color="#121A1E"/></linearGradient>
      <linearGradient :id="`controller-face-${artId}`" x1="35" y1="35" x2="180" y2="143" gradientUnits="userSpaceOnUse"><stop stop-color="#35464B"/><stop offset=".5" stop-color="#263238"/><stop offset="1" stop-color="#151E22"/></linearGradient>
      <radialGradient :id="`halo-${artId}`"><stop stop-color="#20D6CD" stop-opacity=".27"/><stop offset="1" stop-color="#20D6CD" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="110" cy="90" rx="95" ry="74" :fill="`url(#halo-${artId})`"/>

    <template v-if="kind === 'quick-play'">
      <circle cx="108" cy="87" r="65" fill="#071114" fill-opacity=".45"/>
      <circle cx="104" cy="82" r="61" fill="#18272B" stroke="#6FF4EB" stroke-opacity=".33" stroke-width="2"/>
      <circle cx="104" cy="82" r="51" fill="#0D171A" stroke="#20D6CD" stroke-opacity=".38" stroke-width="3" stroke-dasharray="4 7"/>
      <circle cx="100" cy="77" r="40" :fill="`url(#play-face-${artId})`" stroke="#A6FFF6" stroke-width="3"/>
      <circle cx="100" cy="77" r="33" stroke="#083B3C" stroke-opacity=".58" stroke-width="2"/>
      <path d="M91 56.5c0-4.7 5.1-7.4 9-4.8l30 19.8c3.5 2.3 3.5 7.5 0 9.8l-30 19.8c-3.9 2.6-9-.1-9-4.8V56.5Z" fill="#F4FBF8" stroke="#117C7A" stroke-width="2" stroke-linejoin="round"/>
      <path d="m164 28 6 12 14 2-10 10 2 14-12-7-13 6 4-14-9-10 14-.7 4-12Z" :fill="`url(#gold-face-${artId})`"/>
      <path d="m37 37 4 8 9 1.5-6.5 6.5 1.5 9-8-4.5-8 4.5 1.5-9-6.5-6.5 9-1.5 3-8Z" fill="#FFB83D"/>
      <path d="M34 122h21m-10.5-10.5v21m140-17h13m-6.5-6.5v13" stroke="#20D6CD" stroke-width="3" stroke-linecap="round" opacity=".8"/>
      <circle cx="160" cy="112" r="4" fill="#FFB83D"/><circle cx="174" cy="124" r="3" fill="#20D6CD"/>
    </template>

    <template v-else-if="kind === 'library'">
      <path d="m49 39 79-20 44 19-80 23-43-22Z" fill="#11191C" opacity=".42"/>
      <g transform="rotate(-9 84 84)">
        <rect x="35" y="35" width="91" height="107" rx="10" fill="#A96A21" stroke="#FFE0A0" stroke-width="2"/>
        <rect x="42" y="42" width="77" height="93" rx="6" fill="#1A302F"/>
        <path d="M52 54h39v30H52z" fill="#20D6CD" fill-opacity=".3" stroke="#65EFE5" stroke-width="2"/>
        <path d="m65 60 17 9-17 9V60Z" fill="#FFE2A0"/>
        <path d="M52 99h52m-52 9h39m-39 9h46" stroke="#FFCA67" stroke-width="3" stroke-linecap="round"/>
      </g>
      <g transform="rotate(8 145 88)">
        <rect x="101" y="31" width="82" height="111" rx="9" fill="#E4A83E" stroke="#FFF0C7" stroke-width="2"/>
        <rect x="108" y="38" width="68" height="97" rx="5" fill="#182326"/>
        <rect x="116" y="48" width="52" height="50" rx="4" fill="#0F5553"/>
        <path d="M122 89V62l18 14 18-19v32" stroke="#62E6D1" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M119 110h46m-46 9h34" stroke="#FFCE70" stroke-width="3" stroke-linecap="round"/>
      </g>
      <path d="m182 35 5 10 11 1.5-8 8 2 11-10-5.5-10 5.5 2-11-8-8 11-1.5 5-10Z" fill="#20D6CD" stroke="#A0FFF6" stroke-width="1.5"/>
      <circle cx="42" cy="25" r="3" fill="#20D6CD"/><circle cx="191" cy="115" r="4" fill="#FFB83D"/>
    </template>

    <template v-else-if="kind === 'join'">
      <path d="M44 68c13-17 25-22 39-19m-45 4c18-25 35-31 54-26m82 23c-13-17-25-22-39-19m45 4c-18-25-35-31-54-26" stroke="#20D6CD" stroke-width="3" stroke-linecap="round" opacity=".66"/>
      <g transform="rotate(6 110 84)">
        <rect x="69" y="13" width="82" height="145" rx="20" :fill="`url(#phone-face-${artId})`" stroke="#75F2E9" stroke-width="3"/>
        <rect x="77" y="25" width="66" height="112" rx="12" fill="#102124" stroke="#426669" stroke-width="1.5"/>
        <rect x="94" y="19" width="32" height="3" rx="2" fill="#718486"/>
        <rect x="85" y="39" width="50" height="53" rx="6" fill="#0B4949"/>
        <path d="M91 46h12v12H91zm23 0h12v12h-12zM91 69h12v12H91zm23 0h12v12h-12z" fill="#20D6CD"/>
        <path d="M108 46v12h-5V46h5Zm0 23v12h-5V69h5Z" fill="#FFB83D"/>
        <rect x="85" y="101" width="50" height="4" rx="2" fill="#D9E6E2" fill-opacity=".72"/>
        <rect x="85" y="111" width="36" height="4" rx="2" fill="#D9E6E2" fill-opacity=".4"/>
        <circle cx="110" cy="146" r="4" fill="#20D6CD"/>
      </g>
      <path d="m170 34 5 10 11 1.5-8 8 2 11-10-5.5-10 5.5 2-11-8-8 11-1.5 5-10Z" fill="#FFB83D"/>
      <circle cx="47" cy="115" r="4" fill="#FFB83D"/><circle cx="175" cy="124" r="3" fill="#20D6CD"/>
    </template>

    <template v-else>
      <path d="M46 45c-13 0-22 10-26 28l-8 42c-3 15 15 23 26 12l22-22h79l22 22c11 11 29 3 26-12l-8-42c-4-18-13-28-26-28H46Z" fill="#0C1417" opacity=".5" transform="translate(4 7)"/>
      <path d="M48 38c-13 0-22 10-26 28l-8 42c-3 15 15 23 26 12l22-22h79l22 22c11 11 29 3 26-12l-8-42c-4-18-13-28-26-28H48Z" :fill="`url(#controller-face-${artId})`" stroke="#FFCA68" stroke-width="3"/>
      <path d="M58 58v34m-17-17h34" stroke="#20D6CD" stroke-width="8" stroke-linecap="round"/>
      <circle cx="147" cy="62" r="6" fill="#FFB83D" stroke="#FFE5AA" stroke-width="2"/><circle cx="163" cy="77" r="6" fill="#20D6CD" stroke="#A7FFF7" stroke-width="2"/><circle cx="147" cy="92" r="6" fill="#20D6CD" stroke="#A7FFF7" stroke-width="2"/><circle cx="131" cy="77" r="6" fill="#FFB83D" stroke="#FFE5AA" stroke-width="2"/>
      <path d="M97 69h13m-6.5-6.5v13" stroke="#D9E7E3" stroke-width="3" stroke-linecap="round"/><circle cx="106" cy="100" r="3" fill="#718486"/>
      <path d="m53 28 6 11 13 2-9 9 2 13-12-6.5L41 63l2-13-9-9 13-2 6-11Z" fill="#FFB83D"/>
      <path d="M111 31V18m-15 19-7-10m37 10 7-10M78 130h64" stroke="#20D6CD" stroke-width="3" stroke-linecap="round" opacity=".9"/>
      <circle cx="184" cy="35" r="3" fill="#20D6CD"/><circle cx="41" cy="125" r="3" fill="#FFB83D"/>
    </template>
  </svg>
</template>

<style scoped>
.action-art{display:block;width:min(74%,205px);height:auto;filter:drop-shadow(0 13px 17px #0005)}
</style>