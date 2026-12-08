# Self-hosting Games by Tinzia-Labs

Generic runbook for one Docker host on a home LAN. Environment-specific facts
(VM identity, address, backups, ingress, credential custody) live in the Homelab
repository, not here.

## Stack (`docker/selfhost/`)

| Service | Image | Purpose | Exposed |
| --- | --- | --- | --- |
| `caddy` | `caddy:2.11.9-alpine` | single HTTP origin | host `:80` only |
| `app` | built from `docker/Dockerfile` | Nuxt/Nitro app, SQLite at `/app/.data/doot.sqlite` | internal `3000` |
| `relay` | built from `docker/clasp-relay/` (upstream CLASP v4.3.1 commit `b4076b3`) | CLASP WebSocket relay | internal `7330` |
| `garage` | `dxflrs/garage:v2.6.0` (digest-pinned) | S3: uploads, ephemeral blobs, DB backups | internal `3900`/`3902` |

Routing (one origin, so presigned uploads need no CORS):

- `/clasp` → relay (browser uses `ws://<host>/clasp`)
- unsigned `GET/HEAD /doot/uploads/*` → Garage website endpoint (cover images only)
- `/doot`, `/doot/*` → Garage S3 API (SigV4-signed requests only; blobs and backups stay private)
- everything else → app

No PostgreSQL (the app uses libSQL/SQLite), no MinIO, no analytics, no email.

## Data layout (`GAMES_DATA_DIR`, default `/data/games`)

```
app/doot.sqlite        accounts, saved games, decks, playlists (+ predeploy/ snapshots)
garage/meta, data      object store (uploads/, ephemeral/, backups/db/)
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

First-admin bootstrap: the **first account created becomes admin**. Create it
before opening the port to the LAN (bind Caddy to `127.0.0.1` and use an SSH
tunnel: `ssh -L 8080:127.0.0.1:80 <host>`, then browse `http://localhost:8080`).
Confirm `/admin` works, then restart with `GAMES_HTTP_BIND=0.0.0.0`.

## Health

```sh
curl -fsS http://<host>/api/health   # liveness (no DB)
curl -fsS http://<host>/api/ready    # migrations done + DB answers
docker compose ps                    # app and relay report (healthy)
```

## Update

```sh
cd /data/games/src && git fetch && git checkout <commit>
cd docker/selfhost
docker compose --env-file .env exec -T -u node -e SNAPSHOT_LABEL=$(git rev-parse --short HEAD) app \
  node --input-type=module < ../predeploy-snapshot.mjs     # DB snapshot before migrations
GAMES_APP_TAG=$(git rev-parse --short HEAD) docker compose --env-file .env up -d --build app
curl -fsS http://<host>/api/ready
```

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
  write any room's state. Keep the stack on a private network until that is addressed.
- Never reuse the development credentials in `docker/docker-compose.yml`.
- Garage's S3 and admin ports are never published; only Caddy `:80` is.

## ARM64 (future)

`docker/Dockerfile` copies the `@libsql/linux-x64-musl` native addon explicitly. For a
Raspberry Pi build, select `linux-arm64-musl` from `TARGETARCH` there. Garage and Caddy
publish arm64 images; the relay builds natively on arm64.
