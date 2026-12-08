# Games by Tinzia-Labs — Phase 1 acceptance results

Recorded 2026-12-08. This page lists only what was actually exercised; anything not run
is marked as such. The deployment is the self-hosted stack in `docker/selfhost/`
(app, CLASP relay, Garage, Caddy) on one Debian 13 VM (4 vCPU, 4 GB RAM).
Environment-specific identity (VM, address, backup job) is recorded in the Homelab repo.

## How it was tested

- **Production stack:** browser checks from the owner's workstation, plus HTTP checks
  from the host.
- **Isolated test stack:** a second copy of the same compose stack (own project, data,
  throwaway credentials, test-only hostname `games.test`) on the same host, removed after
  testing. All account-creating and automated browser tests ran here, so no test account
  or data ever touched production.
- **Browsers:** Playwright 1.60 headless Chromium in a container on the test stack's
  private network. `relay.clasp.to` and `doot.games` were blackholed in that container,
  so any upstream call would have failed loudly.

## Build, unit tests, typecheck

| Check | Result |
| --- | --- |
| `pnpm test` (Node 22, pnpm 10.10.0) at `020db2b` | 90 files passed, 2 skipped; **1086 passed, 6 skipped** (baseline 1081 + 5 new: storage endpoint routing ×2, emulator data path ×3) |
| `pnpm -r typecheck` | 7/7 workspace projects clean |
| Docker image build (`docker/Dockerfile`) | OK on the deployment host; production runs `games-app:020db2b` |
| CI (`.github/workflows/ci.yml`, GitHub-hosted `ubuntu-latest`) | runs on the PR |

## Upstream smoke scripts (`scripts/*-smoke.mjs`, 46 + `backup-drill`)

First pass, all 47 scripts in sequence: **32 passed, 15 failed**. Every failure was then
re-run alone on an idle host, 90 s apart, and classified:

| Script | Final | Classification |
| --- | --- | --- |
| answer, audience, audience-vote, autolock, categories, crowd-vote, cypher, decks-ref, doodlechain, driver-start, host-kick, host-lifecycle, host-reload, host-resume, image-layout, name-filter, new-games, own-answer, playlists, pool-remix, qod, quickwins, report-flow, spectrum, split-crowd, storychain, teams, unlocked-pick, vote-read, wavelength, backup-drill | pass | first pass |
| pool-typed, preview-frame | pass | **environment:** HTTP 429 from the auth rate limiter (many sign-ups from one IP); pass when spaced out |
| audio | pass | **test drift:** editor previews moved into iframes. Smoke updated, and now also asserts real decode and playback |
| bingo, call-it | pass | **test drift:** a shell-level "End game" button (confirm → new room) was added later. Smokes now click the game's button |
| session, sketch, standings, survey, wager | pass | **test drift:** the host auto-locks a round once everyone has answered. Smokes now tolerate it |
| doodlechain-offload | fail | **test timing:** the round's own countdown expired ("Time! That's locked in") while the script drew 22 dense strokes per phone one by one. Its "drew 0 strokes" line reads a Vue dev-only internal. The offload path itself was verified directly (below) |
| pit-party | fail | **test drift:** all gameplay steps pass; the script then needs `window.__pitRace`, a dev-build-only handle. Issue #3 |
| editor-drag | fail | **test drift:** the selector `.ed-rail-item` no longer exists, and the session cookie is hard-coded to `localhost`. Issue #3 |
| retro-arcade | fail | **open game defect (unconfirmed):** the second phone never gets a controller (seat P2); consistent on two runs. Issue #1 |
| retro-arcade-stream | fail | **open game defect or headless-audio limitation:** no audio packets reach the viewer, and the host viewer count stays empty. Video and peer connection work. Issue #2 |

No shared-platform defect was found by the smokes. The three remaining failures are
specific to Retro Arcade or Pit Party, or are test-harness limits.

## Self-host acceptance probe (`scripts/selfhost-acceptance.mjs`) — PASS

| Requirement | Result |
| --- | --- |
| 2–12 players | **12 real browser phones** across two concurrent rooms (6 each) |
| Multiple rooms, session isolation | each host showed only its own players; room A played 6 rounds to results while room B stayed in its lobby; B's phones never saw A's results |
| Host, player, results | VoteBox (guess + 3-category rate rounds) to final results on the host and all 6 phones |
| Answer secrecy on the wire | no answer key was on the relay before its reveal, across 6 rounds (read by an unauthenticated client) |
| No public relay | all WebSockets went to the self-hosted relay; none to `relay.clasp.to` |
| Audio delivery | crowd MP3s served as `audio/mpeg` with byte ranges (`206`); `applause.mp3` decoded in-browser through Web Audio (7.0 s, 2 ch) |
| Unauthorized relay access | **documented limitation:** an unauthenticated client read 68 addresses and 36 player inputs of another room, and forged results and phase that **room B's phones displayed**; the host screen was unaffected. See `RELAY_SECURITY.md` |

Other upstream smokes cover the remaining items: trivia and scoring (`qod`, `answer`,
`wager`, `standings`; the standalone Buzzer game was not exercised directly), drawing (`sketch`, `doodlechain`), playlists (`playlists`,
`session`), reconnect and host reload (`host-reload`, `host-resume`, `host-kick`),
audience (`audience*`), and custom decks and pools (`decks-ref`, `pool-*`).

## Production checks (from the owner's workstation)

| Check | Result |
| --- | --- |
| `/api/health`, `/api/ready`, `/` | 200 |
| Host a room | room code issued, relay **connected** over `ws://<host>/clasp` |
| External hosts loaded by a page | **none:** only the deployment origin (fonts are local) |
| Fonts | served from `/fonts/*.woff2`; loaded lazily per weight |
| Relay URL served to browsers | the self-hosted relay (runtime `NUXT_PUBLIC_RELAY_URL`); no `relay.clasp.to` anywhere on the page; analytics URL empty |
| `/connect` MCP endpoint | this deployment's own origin, not `doot.games` |
| Audio byte ranges | `GET /audio/applause.mp3` with `Range` → `206`, `Content-Range: bytes 0-1023/98829` |
| Ephemeral blob offload (> 64 KB CLASP frame) | 200 KB JSON POSTed to `/api/rooms/<code>/blobs`, read back byte-identical; the raw object returns `403` on the public S3 path |
| Client allowlist | the owner's workstation gets 200; another LAN host and the VM's own loopback get **403** |

## Backups and restore

| Check | Result |
| --- | --- |
| App DB backup to object storage | hourly private `VACUUM INTO` snapshots in Garage (`backups/db/…`), and they **work while Caddy is unreachable** (server-side S3 uses `SPACES_INTERNAL_ENDPOINT`) |
| Pre-deploy snapshots | written to `app/predeploy/` before each rebuild |
| Isolated restore drill (test stack, real data) | latest backup restored to a separate file: `integrity_check: ok`; counts **identical** to the live DB (4 games, 2 decks, 2 playlists, 6 users); a network-less app container booted on the restored copy to `/api/ready` |
| Production backup restore (non-destructive) | latest backup restored to a separate file, `integrity_check: ok` (no accounts yet) |
| VM backup (PBS) | first scheduled daily backup of the VM, both disks, present on the PBS datastore. A PBS file-level restore was **not** exercised |
| `scripts/backup-drill.mjs` | pass (libSQL `VACUUM INTO` with an open writer, gzip round-trip, integrity) |

## Licensing

- Production npm dependencies (`pnpm licenses list --prod`): 169 packages, all permissive:
  144 MIT, 13 ISC, 5 Apache-2.0, 5 BSD-3-Clause, 2 BSD-2-Clause.
- Fonts are redistributed with their licences (SIL OFL 1.1; Special Elite Apache-2.0).
- Pit Party music is quarantined (rights unverified); the game stays playable.
- No ROMs ship. Retro Arcade was exercised without any ROM content.

## Not tested here (owner actions or future work)

- **First admin account:** done 2026-12-08. The owner created it from the only allowlisted
  workstation; `check-admins.sh` reported `{"users":1,"admins":1}` before LAN access opened.
- **Controlled LAN access:** opened 2026-12-08 with `GAMES_ALLOW_FROM` set to the two home LAN
  subnets. From another LAN host: `/api/health` → 200, and the `/clasp` WebSocket upgrade → 101.
- **Real phones and TVs on the LAN, and iOS Safari audio playback:** pending owner testing on
  the devices. Server-side prerequisites (byte ranges,
  MIME types, same-origin relay) are verified above.
- **Cover-image uploads** (signed-in user, presigned browser PUT through Caddy to Garage):
  **not exercised** end to end; no smoke covers it. The storage routing is unit-tested,
  and the same Garage path is proven by the backup and ephemeral-blob checks.
- Retro Arcade with a legal homebrew ROM on real hardware.
- Gamepads (physical controllers): not exercised.
- Relay restart mid-game: drops live rooms by design (relay state is in memory).
