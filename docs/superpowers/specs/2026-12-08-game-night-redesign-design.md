# Games Home and Server-Hosted Game Night

## Intent

Make the home screen a full-width, television-first game launcher that matches
the approved charcoal, teal and amber reference. Add a real platform-level Game
Night room in which a phone Party Leader and optional television display are
clients, while the Games application server owns membership and play state.

## Goals

- Remove the website navigation bar from the Game Night home screen while keeping
  account, admin, theme, library, builder, decks, support and about access.
- Present four large illustrated navigation tiles and a browsable, artwork-led
  Featured Games rail without the instructional banner or repeated host links.
- Support keyboard, TV remote, touch, gamepad, reduced motion and phone layouts.
- Store Game Night rooms, players, leader authority and authoritative Trivia
  Takedown state on the Games server; permit multiple isolated rooms.
- Let a player join once, play server-managed Trivia Takedown, return to the Game
  Night lobby, and reconnect after browser disconnection.
- Keep old CLASP games working under their current host behavior while adding
  explicit hosting-mode metadata and adapting games incrementally.

## Non-goals for the first vertical slice

- Rewriting all inherited games or removing the CLASP relay.
- Turning a television into an authority or requiring it to remain connected.
- Claiming a room is active from client storage alone.

## Current architecture evidence

- `RoomRuntime` uses CLASP values for phase, rounds, roster and inputs. A browser
  with the `host` role publishes authoritative state and owns score calculation.
- The relay is trustless: role checks and kicks in `RoomRuntime` are client-side
  conventions; CLASP itself does not enforce Party Leader permissions.
- `SessionHostRoom.client.vue` already preserves one room and roster across a
  sequence of compatible games, but its client host owns transitions and scores.
- App database tables currently store game definitions and account data, not
  live rooms. The app already has an additive SQLite/libSQL migration pattern.
- Therefore, the first server-hosted path uses Games API endpoints and database
  transactions for room membership, leader actions and Trivia Takedown state.
  Client snapshots use bounded polling; CLASP remains unchanged for legacy games.

## Architecture

- Game Night room codes are independent, random six-character codes. Each room
  has its own database row, membership records, capability-token hashes, version,
  active game identifier, settings and serialized authoritative state.
- The first participating member is Party Leader. Create/join returns a random
  member capability once; the database stores only its hash. Every privileged
  mutation verifies the capability, room membership, leader identity, current
  game phase and idempotency key inside a transaction.
- The Party Leader is a normal player. A display client is read-only and has no
  player identity. A disconnected leader keeps the role for a grace period; if
  still absent after the grace period, the server promotes the oldest connected
  eligible player. Reconnecting with the same token restores that member.
- Server timestamps own deadlines. Snapshot/action requests reconcile expired
  timers before returning state, so reconnect or process restart does not reset
  the game clock. Snapshots expose only the current public question; answers and
  scoring keys stay server-side until reveal.
- Trivia Takedown is the first `automated` game: the server selects verified
  content, accepts answers/sabotage, resolves MackBack and Mack Madness, scores,
  and publishes results. The display only renders snapshots and cues audio.
- Other games keep their existing CLASP flow until their hosting mode is
  explicitly supported by the Game Night service.

## Homepage behavior

- At `/`, hide the conventional top navigation and footer. Put the existing
  Games by Tinzia-Labs mark upper-left, a verified active-room/player pill and
  compact account/settings controls upper-right.
- If the user has no valid current Game Night, show a truthful inactive room
  pill. Only a server snapshot can supply a room code or live-player count.
- Center “Game Night” and “Good games. Great company.” above four large custom
  vector action tiles. Remove the large joining tutorial banner.
- Show actual playable games in a horizontal 16:9 Featured Games rail with
  title art, detail on focus, and a whole-artwork link to the existing detail
  route. Keep creator games available through Library.
- Preserve theme controls, account/admin/profile, decks, support and attribution
  in settings/profile destinations rather than discarding them.

## Accessibility and security

- Directional focus is spatial and visible; Enter activates; Escape/Back closes
  transient panels. Gamepad navigation follows the same focus order.
- Respect `prefers-reduced-motion`; hide native scrollbars without removing
  touch, wheel or keyboard scrolling.
- Reject wrong-room tokens, non-leader start/settings/end/transfer requests,
  out-of-phase answers, invalid player/question choices and replayed command IDs.
- Never publish correct answers or score authority to phones before reveal.
- Preserve private LAN deployment constraints and the additive migration/backup
  procedure.

## Design calls

- HTTP snapshots and mutations are the first synchronization transport. This
  avoids trusting client writes to CLASP and can be replaced with a server-owned
  push transport later without changing game rules.
- A room has durable server state and a bounded idle expiry; browsers do not
  own its lifetime. A TV is optional.
- The first server-hosted implementation targets Trivia Takedown. This is an
  incremental vertical slice, not a claim that inherited games are automated.
