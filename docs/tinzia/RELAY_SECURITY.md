# CLASP relay security model

Status: **live play is authorized server-side.** Every relay connection goes through
the application-owned authorization gateway (`apps/relay-gateway`), which issues
short-lived, room-scoped session tokens and checks every frame in both directions.
The CLASP relay itself (upstream lumencanvas/clasp v4.3.1, commit `b4076b3`) is
unmodified and reachable only from the gateway on the private container network.

The deployment is still **private-LAN only**. Nothing in this change exposes Games
publicly; see "Remaining limits" before considering that.

## 1. What native CLASP v4.3.1 offers (evaluated 2026-12-08)

Source read at the pinned commit (`deploy/relay/src/{server,config,auth}.rs`,
`crates/clasp-router/src/handlers/*.rs`, `crates/clasp-caps`).

| Capability | At v4.3.1 | Notes |
| --- | --- | --- |
| Connection auth | Yes, but only with `--auth-port` | Turns on `SecurityMode::Authenticated`; HELLO must carry a token |
| CPSK tokens (`cpsk_…`) | Yes | Issued by the relay's own HTTP API (`/auth/register`, `/auth/login`, `/auth/guest`) with scopes from **fixed templates** (`{userId}` substitution only). An app cannot mint a token scoped to `/doot/<ROOM>/input/*/<pid>` |
| Capability tokens (`cap_…`, Ed25519, offline-issued) | Only in a non-default build (`--features caps`) | Would allow app-minted, room-scoped scopes |
| Write scope checks | Yes | SET / PUBLISH / BUNDLE checked against `write:` scopes |
| Read scope checks | Partial | SUBSCRIBE, GET and REPLAY are checked. **The snapshot sent right after WELCOME is the full relay state for every room, filtered only by an optional app-config snapshot filter, never by the session's read scopes** (`handlers/hello.rs`) |
| Snapshot filter rules | Yes (`--app-config`) | Path / owner-by-*relay-session-id* rules; cannot express "this token's room" |
| Token expiry | At HELLO only | An open session is never re-checked; an expired or revoked token keeps its socket |
| Revocation | None for capability tokens; CPSK registry only (no effect on open sessions) | |
| Rate limiting | 30 msg/s per session, hard-coded, only in authenticated mode | Not configurable from the CLI |
| Identity binding (player ↔ name) | None | Application concern |

**Conclusion.** Native authorization cannot meet the requirements without forking:
the post-WELCOME full-state snapshot leaks every room to every authenticated client,
open sessions outlive token expiry and revocation, and app-minted room-scoped tokens
need a non-default build. Per the remediation brief, the alternative evaluated and
built is an **application-owned authorization gateway** in front of an unmodified
relay, rather than a CLASP fork.

## 2. Architecture

```
phone / TV / host browser
   │  ws://<host>/clasp           (CLASP frames, token in HELLO)
   │  POST /clasp/auth/token      (session tokens)
   ▼
 Caddy ──▶ relay-gateway:7331 ──▶ relay:7330   (private network; never routed by Caddy)
```

- **Upstream compatibility.** Browsers use the stock `@clasp-to/core` 4.3.2 client
  and pass the token with the standard `ConnectOptions.token` (CLASP HELLO). The
  gateway strips the token and opens an ordinary open-mode session upstream, so the
  relay binary, its flags and its protocol are untouched. Deployments without the
  gateway (`NUXT_PUBLIC_RELAY_AUTH` unset, e.g. the public relay) behave exactly as before.
- **Policy in one place.** The per-role permissions live in the engine next to the
  address scheme they describe (`packages/engine/src/acl.ts`), so an address change and
  its permission change are made and tested together.

## 3. Tokens, identities and sessions

`POST /clasp/auth/token` with `{ room, role, … }` returns
`{ token, exp, sub, key? }`. Tokens are `dgt1.<claims>.<HMAC-SHA256>` with
`{ room, role, sub, gen, iat, exp, jti }`, valid **120 s** — long enough to open a
socket. The engine fetches a fresh one before every connect and reconnect.

| Role | Request | Identity rule |
| --- | --- | --- |
| host | `secret` (the host tab's per-instance token from `useHostSession`) | The first secret to claim a room code owns it. Another secret gets `409 room-taken`; a brand-new host moves to a fresh code automatically |
| player | `name` (+ `key` on reconnect) | `pid = p_<hash(room+name)>` as before. The first device gets a random **device key**; later requests for that name must present it. While the holder is connected, or within 5 minutes of it leaving (`RECLAIM_IDLE_SEC`), anyone else gets `409` (no QR-code account needed, but no impersonation either). After that grace period the name may move to a new device, and every token issued to the old holder dies (claim generation bump) |
| audience | `id` (`aud_<ROOM>_<random>`) | Same device-key rule; at most 200 audience + display ids per room |
| display | `id` | Same; read-only role used by the TV/watch screen |

The host's secret is never readable by other roles (the gateway filters
`/doot/<ROOM>/host/session` out for non-hosts).

Unused claims do not pile up: a room code whose host never opened a connection is
released after 10 minutes, and an identity that was issued a token but never connected
after 5 minutes. A claimed, used room lives until it is closed or 8 h idle.

**On-screen names.** A player may write only its own `player/<pid>/profile`, and the
host ignores a profile whose `name` does not hash to that pid, so nobody can appear on
the TV, roster or results under another player's name.

**Sessions.** A connection lives while its claim stays valid: the gateway re-checks
every open socket every 2 s and closes it when the identity is revoked or taken over,
when the room is closed, or after **12 h** (the client then reconnects with a new token).

**Revocation.** The host's kick (`RoomRuntime.kickPlayer`) also calls
`POST /clasp/auth/revoke`: the player's socket is closed immediately and the name cannot
be re-claimed until the host restores it. `POST /clasp/auth/close` ends a whole room.

The gateway keeps only hashes of host secrets and device keys. Its HMAC key
(generated on first start, mode 0600) and a small claim snapshot live in
`$GAMES_DATA_DIR/relay-gateway/`, so a gateway restart neither invalidates live rooms
nor hands a held name to someone else. No game state is stored there; the app database
is not involved.

## 4. Permissions (enforced per frame)

Client → relay: each WebSocket message must be exactly one CLASP frame in the binary
encoding (no trailing bytes, no legacy msgpack payload), so the bytes forwarded are the
bytes that were checked. SET/PUBLISH need write permission; SUBSCRIBE must stay inside the
token's room (literal room segment, whole-segment wildcards only); GET needs read
permission; BUNDLE may carry only permitted SET/PUBLISH; locks are host-only; QUERY,
ANNOUNCE and a second HELLO are refused. Relay → client: every SET/PUBLISH/SNAPSHOT
entry is filtered by read permission (this is what removes the full-state snapshot leak).

| Role | May write | May read |
| --- | --- | --- |
| host | everything in its room | everything in its room |
| player | `input/<i>/<own pid>`, `player/<own pid>/{profile,ping,team}`, `control/command` (host still validates the driver), `x/…` keys whose author segment is its own pid (not host-assigned `seat`/`tele`/`assign`), signalling for its **own** stream-viewer ids | shared room state; its own inputs and secret per-player content; **not** other players' inputs, other players' pid-keyed `x/…` channels, or `host/session` |
| audience | `audience/<own id>/ping`, `avote/<i>/<own id>`, signalling for its own stream-viewer ids | shared room state and its own votes |
| display | `audience/<own id>/ping`, signalling for its own stream-viewer ids | shared room state |

Nobody but the host can write `meta`, `config`, `phase`, `round/**` (content, answers,
reveals), `roster`, `standings`, `results/**`, `host/**` or `control/driver`.

Stream viewer ids are `v_<own subject>_<nonce>` (`viewerIdFor` in `acl.ts`). A viewer
may write `x/rtc/hello/<v>`, `x/rtc/<v>/answer` and `x/rtc/<v>/ice-view` only for an id
that names itself, so it cannot inject a forged WebRTC answer into another viewer's
(e.g. the TV's) stream. The offer and host ICE stay host-only.

## 5. Rate limits

| Limit | Default | Setting |
| --- | --- | --- |
| Token / revoke requests per client address | burst 30, then 1/s | `TOKEN_BURST`, `TOKEN_RATE` |
| New room codes claimed per client address | burst 5, then 60/hour | `NEW_ROOMS_PER_HOUR` |
| New WebSockets per client address | burst 40, then 2/s | `CONNECT_BURST`, `CONNECT_RATE` |
| Open WebSockets per client address | 64 | `MAX_CONN_PER_IP` |
| Sockets that have not yet presented a token | 100 overall, closed after 3 s | gateway |
| Authenticated WebSockets overall | 420, plus 40 only hosts may use (each opens one relay session; 460 stays below the relay's 500 so the gateway refuses first and a host is never locked out) | `MAX_CONN` |
| Non-host WebSockets per room | 300 (the host is never counted) | `MAX_CONN_PER_ROOM` |
| Audience + display WebSockets per room | 120, so spectators can never fill a room against its players | `MAX_VIEWER_CONN_PER_ROOM` |
| WebSockets per identity | 2 (a reload's overlap; one token cannot be replayed into many sockets) | gateway |
| WebSockets per client address in one room | 16, host not counted (names are free, so this is what makes stuffing a room with made-up players take many addresses) | `MAX_CONN_PER_IP_PER_ROOM` |
| Host WebSockets per client address | 4 across all rooms (made-up rooms cannot use up the host reserve) | gateway |
| Audience + display identities per room | 200 | `MAX_VIEWERS_PER_ROOM` |
| Messages per connection | burst 240, then 60/s (host ×5); refused frames answered with `ERROR 429`, socket closed after 50 refusals | gateway |
| Frame size | 65,547 bytes, the largest well-formed CLASP frame (larger values go through the ephemeral blob store, threshold 58 KB); at most 256 KB queued while a relay session opens | gateway |
| Token request body | 8 KB at Caddy, 4 KB at the gateway | |
| Relay sessions overall | 500 | relay `--max-sessions` |

Client addresses come from `X-Forwarded-For` as set by Caddy (`TRUST_PROXY=1`).
IPv6 clients are counted per /64. On the private LAN every phone has its own address;
behind one shared NAT (a venue network on a future public deployment) raise the
per-address limits, or a large crowd will be refused. Several hosts behind one address
share the new-room budget (5, then one a minute); a host that is rate-limited retries.
Load tests that drive many players from one machine (`scripts/load-test.mjs`) need
`MAX_CONN_PER_IP_PER_ROOM` and `MAX_CONN_PER_IP` raised for the test run.

A room code is the only thing needed to join, by design (QR joining without accounts).
Someone with the code and many addresses can still fill a room with made-up players;
the host removes them with kick, which revokes them at the gateway.

## 6. Verification

- `apps/relay-gateway/src/gateway.test.ts` (34 tests): real sockets through the gateway
  to an in-process relay that, like v4.3.1, sends its whole state on connect. Covers
  missing/forged/expired tokens, session lifetime, room claims, impersonation and
  takeover, cross-room snapshot leak, cross-room subscribe/get/set, forged
  phase/results/standings/answers/roster/other-player input, bundles, locks, QUERY,
  audience/display vote rules, other players' answers and the host secret never
  delivered, revocation and room close, token/message/connection rate limits, and the
  stock `@clasp-to/core` client with and without a token; plus the review hardening:
  new-room claim limit, unauthenticated-socket cap and hello timeout, overall cap with
  host reserve, per-room / per-spectator / per-identity / per-address-in-room and
  per-address host connection caps, spectator-id cap,
  expiry of unused rooms and identities, IPv6 /64 grouping, and refusal of frames
  with trailing bytes or msgpack payloads.
- `packages/engine/src/room.test.ts`: a profile under another player's name is ignored.
- `packages/engine/src/acl.test.ts`: the policy table above, role by role.
- `packages/engine/src/relay.test.ts`: a fresh token per connect/reconnect; fatal
  token errors (revoked, name taken) stop reconnecting.
- `apps/web/app/utils/relayAuth.test.ts`: host code moves, device-key persistence
  (including blocked storage), error classification.
- `scripts/selfhost-acceptance.mjs` against a running stack: section 4 now asserts the
  attacks are **refused** (no-token client, cross-room spectator, insider forgery,
  impersonation, live revocation, token flood).

## 7. Remaining limits

- **Not reviewed for internet exposure.** Before any public hostname: TLS at the
  Homelab ingress (`wss://`), a second review of the gateway, and load testing at the
  rate limits above. Caddy must list that ingress in `trusted_proxies`, or every
  client shares the ingress's address and the per-address limits cap whole rooms; and
  because a venue's phones usually share one public address,
  `MAX_CONN_PER_IP_PER_ROOM` / `MAX_CONN_PER_IP` must be raised for a public deployment. Keep `GAMES_ALLOW_FROM` for LAN-only access meanwhile.
- **Room codes are still 4 characters.** Anyone who knows (or guesses) a live code can
  join as a player, spectator or display, exactly like the QR flow intends. They cannot
  act as anyone else in it, read another room, or change host-owned state.
- **Name grace period.** A player whose phone has been disconnected for more than
  5 minutes can lose their name to another device that types it (they then join under another
  name). A player who reloads in a browser that blocks storage reconnects only after
  the grace period (shorten `RECLAIM_IDLE_SEC` if that matters more than
  takeover risk at your events); the CLAUDE.md "reconnect is free" invariant now reads "reconnect
  is free for the same device".
- **Content inside permitted writes is not validated** (e.g. a player's own input can
  carry any JSON). Which player wrote it, and into which room, is enforced; what the
  host does with an odd value is up to the game's own validation.
- **Join point.** A player's `joinedAtIndex` (first round it may act on) comes from
  its own profile; a modified client can claim an earlier one and act on rounds it
  joined after. Which player acted is still enforced.
- **Kick state on host reload.** The host's kick list is in memory, while the gateway's
  revocation persists; after a host reload a kicked player stays blocked but no longer
  appears in the kick list. Restore is then by closing and reopening the room.
- The ephemeral blob endpoint (`/api/rooms/<code>/blobs`, the app) is not covered by the
  gateway; it accepts uploads for any room code, size-limited at Caddy.
