#!/bin/sh
# Print how many accounts and admins the Games database holds (counts only, no
# emails). Used to verify the first-admin bootstrap before opening the LAN:
# expect {"users":1,"admins":1} right after the owner signs up.
set -eu
cd "$(dirname "$0")"
docker compose --env-file "${GAMES_ENV_FILE:-.env}" exec -T -w /app/.output/server app node --input-type=module -e "
const { createClient } = await import('@libsql/client')
const c = createClient({ url: 'file:/app/.data/doot.sqlite' })
const r = await c.execute(\"SELECT count(*) AS users, coalesce(sum(role = 'admin'), 0) AS admins FROM user\")
console.log(JSON.stringify(r.rows[0]))"
