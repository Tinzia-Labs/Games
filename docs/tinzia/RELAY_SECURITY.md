# CLASP relay security model and limitations

Status: **the relay must stay on a private, trusted network.** Do not publish
`/clasp` (or the whole Games origin) to the internet, or to a network with untrusted
devices, until the issues below are addressed. This was measured on the self-hosted
stack (`scripts/selfhost-acceptance.mjs`), not inferred.

## How live play works

All in-progress game state lives on the CLASP relay (`docker/clasp-relay`, upstream
lumencanvas/clasp v4.3.1, unmodified). The relay is plain publish/subscribe: it
stores the latest value per address (with a TTL) and fans it out to subscribers. It
knows nothing about games, rooms, hosts or players.

Room state sits under `/doot/<ROOM>/...` (`packages/engine/src/addresses.ts`):

| Writer (by convention) | Addresses |
| --- | --- |
| Host | `meta`, `config`, `phase`, `round/*`, `round/<i>/answer`, `roster`, `standings`, `results/summary`, `host/session` |
| Each player | `input/<i>/<pid>`, `player/<pid>/profile`, `player/<pid>/ping`, `player/<pid>/team` |
| Audience | `audience/<id>/ping`, `avote/<i>/<id>` |

"By convention" is the key point: **the relay enforces none of this.** Connections
are unauthenticated (no token), and there are no per-address ACLs. The application
protects play only through:

- **Unguessable-enough room codes:** 4 characters from a 32-symbol alphabet, about
  1M codes. This deters typos, not enumeration. A client can subscribe to `/doot/**`
  and see every room at once.
- **Host single-writer discipline:** the host never subscribes to its own
  authoritative addresses, so the host screen cannot be steered by a forged value.
- **Answer withholding:** each round's answer key is published only at reveal.
- **Derived identity:** `pid = p_<hash(room + name)>`, so anyone who knows the room
  and a player's display name can compute that player's id.

## Measured on this deployment (2026-12-08)

An unauthenticated client (plain `@clasp-to/core`, no token) on the same network as
the relay:

| Check | Result |
| --- | --- |
| Connect without credentials | **Allowed** |
| Read another room's full state (68 addresses in one VoteBox game) | **Allowed** |
| Read every player's individual answers/ratings (36 inputs) | **Allowed** |
| See a round's answer key before the host revealed it | **Not possible:** none appeared before reveal in 6 rounds |
| Forge `results/summary` + `phase` in another room | **Shown on that room's phones** (fake winner "ROGUE", 9999 pts) |
| Forged values changed the host / big screen | **No:** the host is the single writer and ignores its own addresses |
| Cross-room leakage through the normal app (two rooms, 12 phones) | **None:** each host and phone only showed its own room |

Not individually exercised, but follows directly from the address scheme and the
missing ACLs: forging another player's input (their `pid` is computable from room +
name), inflating the roster with fake pings, overwriting round content, kicking
players by spoofing host-session values, and flooding the relay (only
`--max-sessions=500` bounds connections; there is no per-client rate limit).

## What this means for family game nights

On a home LAN where every device belongs to the household or a guest, the realistic
risk is a guest's device misbehaving, not a targeted attacker. The impact is limited
to live, ephemeral play: wrong scores or results on phones for that game. The
relay cannot reach accounts, saved games or the database; those are behind the app
with better-auth sessions. Guests need no account to play.

Accepted for Phase 1 because:

- The stack listens only on the LAN (`192.168.1.91`), behind Caddy, with an optional
  source allowlist (`GAMES_ALLOW_FROM`).
- The relay port `7330` is never published; it is reachable only through Caddy's
  `/clasp` route on the same origin.

## Not acceptable for

- Internet exposure, or a public `games.tinzia.com` that proxies `/clasp`.
- Untrusted shared networks (guest Wi-Fi with strangers, events, classrooms).
- Anything where scores matter (prizes, wagers).

## Options before any wider exposure (to be evaluated, not started)

1. **Relay auth tokens:** check what connection auth and scoped permissions the
   CLASP relay offers at the pinned version (not yet evaluated here). Issue short-lived, room-scoped tokens from the app (host token: write
   host addresses; player token: write only `input/*/<own pid>` and own profile/ping).
   This needs engine changes plus relay configuration.
2. **Host-validated results:** phones would trust only values signed by the host
   (an HMAC with a per-room key handed out at join). This stops forged
   results/phase/standings even without relay ACLs.
3. **Network isolation:** keep `/clasp` on the LAN even if the web UI is ever
   published; terminate external access at an authenticating proxy (for example
   Authentik). Guests would then need an identity, which conflicts with
   "join by QR, no account".
4. **Rate limiting** per client at Caddy for `/clasp` upgrades.

The relay's own `/healthz` (port 7360) is internal to the container network.
