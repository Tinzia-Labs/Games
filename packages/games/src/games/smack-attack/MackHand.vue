<template>
  <svg class="mack-hand" viewBox="0 0 260 290" role="img" aria-label="Mack’s giant cartoon hand">
    <defs>
      <linearGradient id="mack-skin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe5a5"/><stop offset=".48" stop-color="#f4bd70"/><stop offset="1" stop-color="#d98950"/></linearGradient>
      <linearGradient id="mack-cuff" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#30dfcb"/><stop offset="1" stop-color="#087c79"/></linearGradient>
    </defs>
    <path class="cuff-shadow" d="M43 211h174v68H43z" />
    <path class="cuff" d="M48 208h164v65H48z" />
    <path class="hand-shadow" d="M35 181c-4-25 1-43 17-50l7-71c1-14 12-23 25-21 12 1 20 11 19 24l-3 46 7-81c1-14 12-23 25-22 13 1 21 12 20 25l-4 82 9-67c2-13 13-21 25-19 13 2 20 13 18 26l-9 71 8-37c3-12 14-19 26-16 12 3 19 15 16 27l-14 66c-7 35-32 58-67 58h-48c-38 0-71-16-77-41z" />
    <path class="hand-fill" d="M35 174c-4-25 1-43 17-50l7-71c1-14 12-23 25-21 12 1 20 11 19 24l-3 46 7-81c1-14 12-23 25-22 13 1 21 12 20 25l-4 82 9-67c2-13 13-21 25-19 13 2 20 13 18 26l-9 71 8-37c3-12 14-19 26-16 12 3 19 15 16 27l-14 66c-7 35-32 58-67 58h-48c-38 0-71-16-77-41z" />
    <path class="shine" d="M70 69c2-20 11-29 21-26 7 2 10 9 9 18l-2 22m26-6 3-44c1-9 7-15 14-14 8 1 12 7 11 16l-3 42m36-19-5 44" />
    <path class="crease" d="M85 126c16 7 34 8 52 4m-64 37c18 8 38 9 57 5m-49 34c21 8 44 8 65 3" />
    <path class="cuff-stripe" d="M48 224h164" />
    <path class="cuff-glint" d="M58 214h144" />
  </svg>
</template>

<style scoped>
.mack-hand{display:block;width:min(270px,55vw);height:auto;overflow:visible;filter:drop-shadow(0 12px 0 #081b1ecc) drop-shadow(0 0 18px #19c2ae35)}
.hand-shadow{fill:#944d43;stroke:#12201f;stroke-width:13;stroke-linejoin:round}
.hand-fill{fill:url(#mack-skin);stroke:#182322;stroke-width:9;stroke-linejoin:round}
.shine{fill:none;stroke:#fff1c5;stroke-width:5;stroke-linecap:round;opacity:.8}
.crease{fill:none;stroke:#bd754d;stroke-width:6;stroke-linecap:round;opacity:.85}
.cuff-shadow{fill:#075451;stroke:#182322;stroke-width:10;stroke-linejoin:round}
.cuff{fill:url(#mack-cuff);stroke:#182322;stroke-width:9;stroke-linejoin:round}
.cuff-stripe{stroke:#ffb23f;stroke-width:9}
.cuff-glint{stroke:#b0fff1;stroke-width:3;stroke-linecap:round;opacity:.75}
</style>
