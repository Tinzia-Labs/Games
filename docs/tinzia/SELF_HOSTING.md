# Self-hosting Games by Tinzia-Labs

Generic runbook for one Docker host on a home LAN. Environment-specific facts
(VM identity, address, backups, ingress, credential custody) live in the Homelab
repository, not here.

## Stack (`docker/selfhost/`)

| Service | Image | Purpose | Exposed |
| --- | --- | --- | --- |
| `caddy` | `caddy:2.11.9-alpine` | single HTTP origin | host `:80` only |
| `app` | built from `docker/Dockerfile` | Nuxt/Nitro app, SQLite at `/app/.data/doot.sqlite` | internal `3000` |
| `relay` | built from `docker/clasp-relay/` (upstream CLASP v4.3.1 commit `b4076b3`) | CLASP WebSocket relay | internal `7330`, reachable only from `relay-gateway` |
| `relay-gateway` | built from `docker/relay-gateway/` (`apps/relay-gateway`) | session tokens + per-frame authorization in front of the relay ([RELAY_SECURITY.md](RELAY_SECURITY.md)) | internal `7331` |
| `garage` | `dxflrs/garage:v2.6.0` (digest-pinned) | S3: uploads, ephemeral blobs, DB backups | internal `3900`/`3902` |

Routing (one origin, so presigned uploads need no CORS):

- requests from addresses outside `GAMES_ALLOW_FROM` (when set) → `403`, for every route
- existing audio/video files (`*.mp3`, `*.ogg`, `*.wav`, …) → Caddy `file_server` from the
  checked-out `apps/web/public` (byte ranges / `206`, which Nitro does not do and iOS
  Safari needs for `<audio>`)
- `/clasp`, `/clasp/auth/*` → relay-gateway (browser uses `ws://<host>/clasp`; the
  gateway is the only route to the relay)
- unsigned `GET/HEAD /doot/uploads/*` → Garage website endpoint (cover images only)
- `/doot`, `/doot/*` → Garage S3 API (SigV4-signed requests only; blobs and backups stay private)
- everything else → app

No PostgreSQL (the app uses libSQL/SQLite), no MinIO, no analytics, no email.

The browser-facing relay URL and origin are applied at **runtime**
(`NUXT_PUBLIC_RELAY_URL` / `NUXT_PUBLIC_BASE_URL`, set by compose from `.env`); Nuxt
otherwise bakes the build-time default `wss://relay.clasp.to` into the client. The app's
own S3 traffic (DB backups, ephemeral room blobs, lifecycle rule) goes to Garage over
the container network (`SPACES_INTERNAL_ENDPOINT=http://garage:3900`), so backups work
even when Caddy is unreachable; only presigned browser uploads use `SPACES_ENDPOINT`.

## Data layout (`GAMES_DATA_DIR`, default `/data/games`)

```
app/doot.sqlite        accounts, saved games, decks, playlists (+ predeploy/ snapshots)
garage/meta, data      object store (uploads/, ephemeral/, backups/db/)
relay-gateway/         token key (`secret`, 0600, generated on first start) and the
                       room/identity claim snapshot (`state.json`); no game state
caddy/                 Caddy state
```

Put `GAMES_DATA_DIR` on a disk that the host's backup system covers.

## First install

Credentials are never kept in this repository or in `.env`. The host's credential
authority renders two files (for Tinzia-Labs: Homelab's central Vault via
`configure-games-secrets.yml`):

| File | Keys |
| --- | --- |
| `$GAMES_SECRETS_DIR/app.env` | `SESSION_PASSWORD` (≥32 chars), `SPACES_KEY` (`GK` + 24 hex), `SPACES_SECRET` (64 hex) |
| `$GAMES_SECRETS_DIR/garage.env` | `GARAGE_RPC_SECRET` (64 hex), `GARAGE_ADMIN_TOKEN` |

```sh
git clone https://github.com/Tinzia-Labs/Games.git /data/games/src
cd /data/games/src/docker/selfhost
cp .env.example .env        # non-secret: addresses, data and secrets directories
mkdir -p /data/games/app /data/games/garage/meta /data/games/garage/data /data/games/caddy
docker compose --env-file .env build
docker compose --env-file .env up -d garage
./init-garage.sh            # layout, bucket, imports the app key from app.env, website mode
GAMES_HTTP_BIND=127.0.0.1 docker compose --env-file .env up -d   # private first boot
```

### First-admin bootstrap (do this before anyone else can reach the app)

The **first real account becomes admin** (`ensureFirstAdmin`; accounts on reserved
test domains such as `@example.com` or `.test` are skipped). Sign-up has no email
verification, so:

- Do **not** rely on `DOOT_ADMIN_EMAILS` for bootstrap. Allowlisted emails are always
  admin, so whoever registers that address first, on any reachable network, gets admin.
- An SSH tunnel to `localhost` does not work: in production, better-auth trusts only
  `PUBLIC_BASE_URL` as an origin.

Procedure:

1. In `.env`, set `GAMES_HTTP_BIND=0.0.0.0` and `GAMES_ALLOW_FROM=<owner workstation IP>/32`,
   then `docker compose --env-file .env up -d caddy`. Every other address gets `403`.
2. From that workstation, open `<PUBLIC_BASE_URL>/login`, create the owner account, and
   choose a strong password (store it in the owner's password manager).
3. Verify: `/admin` opens for that account, and the DB shows exactly one admin:
   `./check-admins.sh` must print `{"users":1,"admins":1}`.
4. Remove `GAMES_ALLOW_FROM` from `.env` (or widen it to the LAN CIDRs) and
   `docker compose --env-file .env up -d caddy`.

## Health

```sh
curl -fsS http://<host>/api/health   # liveness (no DB)
curl -fsS http://<host>/api/ready    # migrations done + DB answers
docker compose ps                    # app and relay report (healthy)
```

## Update

From the Admin workstation, run `scripts/deploy-selfhost.sh`. It defaults to
`origin/main`; pass a full SHA to redeploy an earlier commit already on `main`.
The script verifies the target on both the workstation and VM, refuses a dirty
deployment checkout, snapshots the live SQLite database before migrations,
caps the selected BuildKit builder's reclaimable cache at 8 GiB while targeting
at least 12 GiB free on `/`, builds and recreates only the app services, then
waits for `/api/ready`. The cap applies only to BuildKit cache records; it does
not prune images, containers, volumes, app data, Garage objects or DB snapshots.
Before building, deployment stops if the root filesystem still has under 8 GiB
free. It also installs a Games-scoped systemd timer that reports root disk usage
every 15 minutes (`games-disk-monitor.timer`). It emits a journal notice at 80%
used or under 16 GiB free, and a warning at 90% used or under 8 GiB free. Inspect
it with `systemctl status games-disk-monitor.timer` and
`journalctl -t games-disk-monitor`. It uses the VM's existing
`/data/games/secrets/` files without reading or replacing them.

VM191's earlier disk-full incident was BuildKit accumulation: Buildx reported
29.15 GB across 336 cache entries, 26.68 GB reclaimable. Repeated app builds
left output-copy and package-build scratch records; the weekly host prune retains
cache for 14 days and therefore did not cap growth during frequent deployments.
The daemon's default 46.57 GiB cache ceiling also exceeded the VM's 32 GB root
disk. Deployment now sets a smaller per-invocation cache cap without changing
the Homelab-wide Docker GC policy or its existing weekly timer.
Override the target with `GAMES_DEPLOY_HOST` and `GAMES_DEPLOY_KEY` only when
the authorized SSH endpoint or key path changes.

The Tinzia-Labs VM publishes Caddy only on its private LAN address
(`GAMES_HTTP_BIND=192.168.1.91`). The deployment script rejects wildcard or
non-private addresses and checks that the selected address belongs to the VM.
Keep the router free of WAN port forwards for Games. For another private host,
set `GAMES_HTTP_BIND` to that host's RFC1918 address before deploying.

Rollback: check out the previous commit and repeat (schema changes are additive), or
restore the predeploy snapshot (below).

## Backup and restore

- The app uploads a private, consistent `VACUUM INTO` snapshot to `doot/backups/db/`
  ~30 s after boot and hourly.
- `GAMES_DATA_DIR` holds the live DB and the object store; back up the disk (the
  Homelab VM is covered by daily PBS).

Restore the DB from a file snapshot:

```sh
docker compose --env-file .env stop app
cp /data/games/app/doot.sqlite /data/games/app/doot.sqlite.before-restore
cp /data/games/app/predeploy/<snapshot>.sqlite /data/games/app/doot.sqlite
rm -f /data/games/app/doot.sqlite-wal /data/games/app/doot.sqlite-shm
docker compose --env-file .env start app && curl -fsS http://<host>/api/ready
```

`scripts/restore-db.mjs` restores from an object-store backup key.

## Security notes

- The CLASP relay has **no authentication**: anyone who can reach `/clasp` can read and
  write any room's state, including forging results that phones display. Keep the stack
  on a private, trusted network. See `RELAY_SECURITY.md`.
- Never reuse the development credentials in `docker/docker-compose.yml`.
- Garage's S3 and admin ports are never published; only Caddy `:80` is.

## Second instance (acceptance testing)

An isolated copy can run beside production with its own project name, data, secrets
and port, using a test-only hostname that resolves only inside its Docker network:

```sh
# test.env: GAMES_ENV_FILE=test.env, GAMES_DATA_DIR=/data/games-test,
# GAMES_SECRETS_DIR=/data/games-test/secrets, GAMES_HTTP_BIND=127.0.0.1,
# GAMES_HTTP_PORT=8081, GAMES_HOSTNAME_ALIAS=games.test, PUBLIC_BASE_URL=http://games.test,
# CLASP_RELAY_URL=ws://games.test/clasp, SPACES_ENDPOINT=http://games.test, ...
export COMPOSE_PROJECT_NAME=games-test
docker compose --env-file test.env up -d garage && GAMES_ENV_FILE=test.env ./init-garage.sh
docker compose --env-file test.env up -d
```

Run browsers on the `games-test_default` network (for example the
`mcr.microsoft.com/playwright:v1.60.0-noble` image) with `BASE_URL=http://games.test`.
Remove it afterwards (`docker compose --env-file test.env down -v`, then delete its data
and secrets directories).

## ARM64 (future)

`docker/Dockerfile` copies the `@libsql/linux-x64-musl` native addon explicitly. For a
Raspberry Pi build, select `linux-arm64-musl` from `TARGETARCH` there. Garage and Caddy
publish arm64 images; the relay builds natively on arm64.
