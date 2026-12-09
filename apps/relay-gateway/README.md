# @doot-games/relay-gateway

Authorization gateway in front of an **unmodified** CLASP relay. Browsers connect to the
gateway (`ws://<host>/clasp`) with a short-lived, room-scoped session token in the
standard CLASP HELLO; the gateway checks every frame in both directions against the
engine's access policy (`packages/engine/src/acl.ts`) and forwards the rest to the
relay on the private network.

Why it exists, and what native CLASP v4.3.1 could and could not do:
[`docs/tinzia/RELAY_SECURITY.md`](../../docs/tinzia/RELAY_SECURITY.md).

## Surface

| Endpoint | Purpose |
| --- | --- |
| `POST /auth/token` `{room, role, secret \| name \| id, key?}` | Session token (120 s) for one role in one room; claims the room (host) or the identity (player/audience/display) |
| `POST /auth/revoke` `{room, secret, sub, restore?}` | Host only: revoke (kick) or restore an identity; closes its live sockets |
| `POST /auth/close` `{room, secret}` | Host only: end the room and every session in it |
| `GET /healthz` | Liveness |
| WebSocket `/` or `/clasp` (subprotocol `clasp`) | The gated relay connection |

Paths are also accepted with a `/clasp` prefix, so it works behind Caddy's `/clasp*` route.

## Files

- `src/gateway.ts` HTTP + WebSocket proxy, continuous re-validation
- `src/filter.ts` per-frame verdicts (pure)
- `src/registry.ts` room / identity claims, revocation, snapshot (hashes only)
- `src/token.ts` HMAC session tokens
- `src/ratelimit.ts` token buckets
- `src/main.ts` environment configuration (documented at the top of the file)

## Develop

```sh
pnpm --filter @doot-games/relay-gateway build   # dist/main.mjs (single bundled file)
RELAY_URL=ws://localhost:7330 GATEWAY_SECRET_FILE=.data/secret GATEWAY_STATE_FILE=.data/state.json \
  node apps/relay-gateway/dist/main.mjs
pnpm vitest run apps/relay-gateway                # security regression tests
```

Point the app at it with `CLASP_RELAY_URL=ws://<gateway>/clasp` and
`NUXT_PUBLIC_RELAY_AUTH=1`; the app and the gateway must share an origin (Caddy), since
the gateway sends no CORS headers.
