# Games by Tinzia-Labs — Phase 1 baseline audit

Scope: the upstream Doot platform imported at `c72e19e96ca798aa77f5e71808cab0dc170fe9c2`
(upstream `virgilvox/doot-games`, MIT). This file records what the import contains,
what was changed for safe self-hosting, and what is known not to work yet. It is a
record of evidence, not a feature promise; see `ACCEPTANCE.md` for what was actually
exercised on the deployment.

## Repository safety

| Item | Finding | Action |
| --- | --- | --- |
| `.github/workflows/deploy.yml` | On every push to `main`: GitHub-hosted runners, build + push to `ghcr.io/virgilvox/doot-games`, SSH roll-out to the upstream droplet (`DROPLET_HOST`, `DEPLOY_SSH_KEY`), then a gameplay smoke against `https://doot.games`. | Workflow disabled on Tinzia-Labs/Games (2026-12-07) and removed. Replaced by `.github/workflows/ci.yml`: test, typecheck, build only, on GitHub-hosted `ubuntu-latest` (owner decision: the public repo stays out of the private Homelab runner group), no secrets, no deploy job. |
| The one run that fired (import push, run `47985352523`) | `check` passed; `build` failed at the GHCR push (no permission to the upstream registry); `deploy` and `smoke` were skipped. | No upstream production system was contacted. No repository secrets exist on Tinzia-Labs/Games. |
| `docker/docker-compose.yml` | Development credentials (`minioadmin`, `doot:doot`, dev session password), unused PostgreSQL, public relay. | Left as upstream's dev stack; **not used** for deployment. |
| `docker/docker-compose.prod.yml`, `docker-compose.deploy.yml`, `Caddyfile` | Upstream droplet/doot.games production files (GHCR image, GoatCounter, doot.games vhosts). | Kept for upstream parity; **not used**. Self-hosting uses `docker/selfhost/`. |
| Hard-coded upstream URLs | Footer/privacy/terms link to upstream GitHub, hack.build, Ko-fi/Patreon; password-reset fallback origin `https://doot.games` (only used when `PUBLIC_BASE_URL` is unset). | Attribution links left (out of scope: no rebranding). `PUBLIC_BASE_URL` is always set in self-host. |

## Baseline verification (upstream code, unmodified)

Node 22, pnpm 10.10.0 (`packageManager` pin).

| Check | Result |
| --- | --- |
| `pnpm test` (Vitest) | 89 files passed, 2 skipped; **1081 tests passed, 6 skipped** (run `47985352523`, Node 22) |
| `pnpm -r typecheck` | 7/7 workspace projects clean (engine, plugin-bridge, themes, sdk, ui, games, web) |
| Production build | See `ACCEPTANCE.md` (Docker image build on the deployment host) |

The 2 skipped files are live-service tests that need a real relay / S3 endpoint
(`relay.live.test.ts`, `storage.s3.test.ts`).

## Game inventory (38 registered modules)

Source of truth: `packages/games/src/registry.ts` and the server-safe mirror
`packages/games/src/catalog.ts` (`flagship` flag).

**Ready-to-play "Games From Doot" (30)** — ship their own content; host and play immediately.
Pool games also accept a deck of your own content (deck kind in brackets).

| id | Name | Type |
| --- | --- | --- |
| quip-clash | Quip Clash | write + vote [prompt] |
| mad-libs | Mad Libs | fill blanks + vote [generic] |
| split-room | Split the Room | divisive yes/no [prompt] |
| fib-finder | Fib Finder | bluff trivia [quiz] |
| sketch-spot | Sketch & Spot | drawing + vote [prompt] |
| circuit-cypher | Circuit Cypher | rap battle, TTS |
| what-you-didnt-know | What, You Didn't Know That? | buzz-in trivia [quiz] |
| backronym | Backronym | write + vote [prompt] |
| open-mic | Open Mic | one-liners, TTS [prompt] |
| hivemind | Hivemind | match the crowd [prompt] |
| most-likely | Most Likely To | vote a player [prompt] |
| ballpark | Ballpark | numeric trivia [quiz] |
| faker | Faker | hidden-role clue game [card] |
| truth-or-share | Truth or Share | spotlight prompts [prompt] |
| quiz-or-die | Quiz or Die | elimination trivia show [quiz] |
| type-the-answer | Type the Answer | free-text trivia [quiz] |
| would-you-rather | Would You Rather | forced choice [generic] |
| tier-list | Tier List | collaborative S–D board [prompt] |
| over-under | Over / Under | estimation trivia [quiz] |
| categories | Categories | letter + categories race [prompt] |
| survey | Survey | top-answers survey [quiz] |
| spectrum | Spectrum | slider hot takes [generic] |
| wager | Wager | betting trivia [quiz] |
| story-chain | Story Chain | pass-it-on writing |
| doodle-chain | Doodle Chain | draw/describe telephone |
| wavelength | Wavelength | clue + dial guessing |
| bingo | Bingo | per-player cards |
| call-it | Call It | live predictions |
| retro-arcade | Retro Arcade | phone/gamepad controllers for a user-supplied ROM (**no ROMs included**) |
| pit-party | Pit Party | split-screen kart racing |

**Configurable game types / builder templates (8)** — generic formats whose default
content is placeholder; author content in the editor (`/create`, `/editor`) first.

| id | Name | Format |
| --- | --- | --- |
| guess | Guess | multiple choice with a right answer |
| rate | Rate | score subjects on a scale |
| poll | Poll | opinion questions |
| rank | Rank | order items |
| draw | Draw | sketch a prompt |
| buzzer | Buzzer | first-correct buzz-in |
| votebox | VoteBox | Guess then Rate (original Doot) |
| custom | Custom | mix any blocks, or paste a markdown game spec |

## Existing capabilities (from code and upstream docs)

- Host on a big screen; players join from phones by room code or QR, no account.
- Audience/spectator mode (`/watch`), playlists and multi-game sessions (`/playlists`, session host).
- Builder/editor with block "recipes", markdown game import, content decks (`/decks`).
- Accounts (better-auth, argon2id) only for saving games/decks; first account becomes admin.
- Answer withholding (answers published per round at reveal), derived player identity
  with free reconnect, host reload/resume via a claimed room token.
- Touch gamepads / phone controllers (Retro Arcade, Pit Party), drawing canvas (Pixi).
- Uploads (cover images) and ephemeral room blobs via S3 presigned URLs; hourly private
  SQLite `VACUUM INTO` backups to the object store.
- Admin console (`/admin`): status, errors ring, last backup.
- MCP endpoint (`/mcp`) + OAuth for "Connect with Claude" (not enabled/validated here).

## External runtime dependencies

| Dependency | Used by | Self-host status |
| --- | --- | --- |
| CLASP relay `wss://relay.clasp.to` | all live play | **Replaced** by the self-hosted relay (`docker/clasp-relay`). |
| DigitalOcean Spaces | uploads, blobs, backups | **Replaced** by self-hosted Garage. |
| Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`) | every page | **Replaced:** the seven families are self-hosted in `apps/web/public/fonts` (latin + latin-ext, with licences). |
| EmulatorJS CDN `cdn.emulatorjs.org/stable/data/` | Retro Arcade only | **Still external by default (deferred).** The path is configurable at runtime (`NUXT_PUBLIC_EMULATORJS_DATA_URL`); mirroring the cores is deferred, see below. Every other game works offline. |
| Google STUN (`stun*.l.google.com`) | Retro Arcade / Pit Party spectator WebRTC streams | **Optional, deferred.** On one LAN, peers connect via host candidates without STUN; STUN only helps across NAT. No TURN configured. |
| GoatCounter (`NUXT_PUBLIC_GOATCOUNTER_URL`) | analytics | **Disabled** (unset; no script loaded). |
| Resend email API | password reset | **Disabled** (no key; reset links print to the app log). |
| Browser TTS (`speechSynthesis`) | Circuit Cypher, Open Mic | Device-local; no network. |

## Licensing review

- Application: MIT (`LICENSE`, "the Doot contributors"); upstream history and attribution preserved.
- CLASP relay: lumencanvas/clasp, MIT OR Apache-2.0 (built unmodified from source).
- Garage: AGPL-3.0, run unmodified as a separate network service (not linked into the app).
- Caddy: Apache-2.0. Node/Alpine base image: as upstream.
- Crowd audio: CC BY 3.0 (lonemonk) and public domain, credited in `apps/web/public/audio/CREDITS.txt`.
- Cover art: generated by `scripts/gen-covers.mjs` from in-repo HTML/CSS/SVG.
- Fonts: Baloo 2, Figtree, DM Mono, Creepster, Nosifer, VT323 (SIL OFL 1.1) and Special
  Elite (Apache-2.0), redistributed in `apps/web/public/fonts` with their licence texts
  (`scripts/vendor-fonts.py` regenerates them). Pit Party's CSS names Bungee, Chakra Petch and
  IBM Plex Mono, which upstream never loaded; it renders with system fallbacks.
- EmulatorJS (deferred mirror): EmulatorJS and its cores are GPL-3.0 (some cores carry
  their own, sometimes non-commercial, licences). Mirroring them onto the LAN host means
  redistributing those binaries to every browser, which brings GPL source-availability
  obligations and a per-core licence review. That's why it's deferred. Until then Retro
  Arcade needs internet access to the CDN, and ROMs are always user-supplied.
- **Pit Party audio — quarantined.** Upstream shipped 8 MP3s (`apps/web/public/pit-party/audio/`)
  cut from commercial packs ("RacingMusicPack", "FREE CAR SFX pack") that the *upstream*
  owner said they had rights to, with no license in the repo. Redistribution rights could
  not be verified, so they were removed from the tree and are no longer requested
  (`SAMPLE_FILES` is empty in `pit-party/engine/audio.ts`). Pit Party stays fully playable:
  engine/ambience/SFX are synthesized and GO/win/crash fall back to synthesized versions;
  only the music loops are silent. The files remain in imported Git history (history is not
  rewritten); restoring music needs rights-verified replacements (see the README there).
- Retro Arcade ships **no ROMs**. Only legally distributable homebrew/public-domain ROMs
  may be used for testing; none are committed.
- npm dependency licenses: summarized in `ACCEPTANCE.md` from `pnpm licenses list` on the
  build host.

## Known limitations (upstream behaviour, unchanged)

- **Relay has no authentication.** Any client that can reach the relay can read or write
  any address. Room isolation relies on unguessable room codes and host-token claims, and
  answer secrecy on the host withholding answers until reveal. Spectators can read published
  state by design. Mitigation here: relay is reachable only on the private LAN. Do not expose
  it publicly without revisiting this.
- Plain HTTP on the LAN: clipboard "copy link" buttons need a secure context and fail
  silently; everything else works. TLS arrives with the Homelab ingress.
- libSQL native addon is hard-coded to `linux-x64-musl` in `docker/Dockerfile`; an ARM64
  (Raspberry Pi) build needs the `linux-arm64-musl` addon selected by `TARGETARCH`. Garage,
  Caddy and the relay build are multi-arch-capable.
- `postgres://` `DATABASE_URL` silently falls back to SQLite; PostgreSQL is not used.
- Relay state is in memory: a relay restart drops live rooms (saved games are unaffected).
- Single host, no horizontal scaling; family-sized sessions are the target.
