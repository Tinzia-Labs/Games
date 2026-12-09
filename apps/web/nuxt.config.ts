import { allThemesCss } from '@doot-games/themes'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  future: { compatibilityVersion: 4 },
  devtools: { enabled: false },

  // `/dev/*` are visual-QA showcases, except the authenticated Mack Studio
  // surface. Drop other routes from production so they neither publish showcases
  // nor pull the whole game registry into a client chunk.
  // (`ignore` globs did not exclude them; removing the routes here does.) `nuxi build`
  // sets NODE_ENV=production itself before this runs, so it fires in CI/Docker even
  // though the Dockerfile only sets NODE_ENV in its RUNTIME stage. The production
  // allowlist contains only `/dev/mack-studio`.
  hooks: {
    'pages:extend'(pages) {
      if (process.env.NODE_ENV !== 'production') return
      for (let i = pages.length - 1; i >= 0; i--) {
        if (pages[i]?.path.startsWith('/dev') && pages[i]?.path !== '/dev/mack-studio') pages.splice(i, 1)
      }
    },
  },


  // Workspace packages ship TypeScript/SFC source; let Nuxt transpile them.
  build: {
    transpile: [
      '@doot-games/engine',
      '@doot-games/sdk',
      '@doot-games/ui',
      '@doot-games/games',
      '@doot-games/themes',
    ],
  },

  css: ['@doot-games/themes/base.css', '@doot-games/ui/styles.css'],

  app: {
    head: {
      title: 'Games by Tinzia-Labs · Game Night',
      htmlAttrs: { 'data-theme': 'doot', lang: 'en' },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#14171B' },
        {
          name: 'description',
          content:
            'Self-hostable live party games. Host on a screen, everyone joins from their phone.',
        },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        // Fonts are self-hosted (public/fonts, SIL OFL / Apache-2.0) so the app has no
        // external runtime dependency and works fully offline on a LAN.
        { rel: 'stylesheet', href: '/fonts/fonts.css' },
      ],
      // Inject the generated theme tokens server-side so there is no FOUC.
      style: [{ id: 'doot-theme-vars', innerHTML: allThemesCss() }],
    },
  },

  runtimeConfig: {
    public: {
      relayUrl: process.env.CLASP_RELAY_URL || 'wss://relay.clasp.to',
      baseUrl: process.env.PUBLIC_BASE_URL || '',
      // True when the relay sits behind the authorization gateway (apps/relay-gateway):
      // every socket then opens with a short-lived, room-scoped session token. Set at
      // RUNTIME via NUXT_PUBLIC_RELAY_AUTH=1. Off = the open/public relay, as before.
      relayAuth: process.env.CLASP_RELAY_AUTH === '1',
      // Origin of the self-hosted GoatCounter instance (e.g. https://stats.doot.games).
      // Empty = analytics off, so the tracking script is never loaded. Set at
      // RUNTIME via NUXT_PUBLIC_GOATCOUNTER_URL (Nuxt's public-runtimeConfig env
      // convention; a plain build-time GOATCOUNTER_URL is the fallback default).
      // See plugins/analytics.client.ts and docs/deploy.md.
      goatcounterUrl: process.env.GOATCOUNTER_URL || '',
      // Optional TURN relay for the Retro Arcade spectator stream (WebRTC), for
      // viewers behind NATs that STUN can't traverse. CLASP is signaling-only, so
      // TURN is a SEPARATE server (e.g. coturn). Empty = STUN-only (the default).
      // Set at RUNTIME via NUXT_PUBLIC_TURN_URL / _TURN_USERNAME / _TURN_CREDENTIAL
      // (url may be a comma-separated list). See plugins/rtc.client.ts + docs/deploy.md.
      turnUrl: process.env.TURN_URL || '',
      // Optional local mirror of EmulatorJS's data/ folder for Retro Arcade, set at
      // RUNTIME via NUXT_PUBLIC_EMULATORJS_DATA_URL. Empty = the public CDN.
      emulatorjsDataUrl: '',
      turnUsername: process.env.TURN_USERNAME || '',
      turnCredential: process.env.TURN_CREDENTIAL || '',
    },
  },
})
