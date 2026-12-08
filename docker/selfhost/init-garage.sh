#!/bin/sh
# One-time Garage bootstrap for the Games stack: single-node layout, the "doot"
# bucket, the app's S3 key imported from $GAMES_SECRETS_DIR/app.env (the key
# pair is owned by the credential authority, not generated here), read/write on
# the bucket, and website mode (served ONLY via Caddy for doot/uploads/*).
# Idempotent: re-running skips finished steps. Prints no secret values.
set -eu
cd "$(dirname "$0")"
ENV_FILE=${GAMES_ENV_FILE:-.env}   # a second instance: GAMES_ENV_FILE=x.env COMPOSE_PROJECT_NAME=y
[ -f "$ENV_FILE" ] || { echo "$ENV_FILE missing" >&2; exit 1; }
SECRETS_DIR=$(sed -n 's/^GAMES_SECRETS_DIR=//p' "$ENV_FILE" | tail -1)
SECRETS_DIR=${SECRETS_DIR:-/data/games/secrets}
APP_ENV="$SECRETS_DIR/app.env"
[ -r "$APP_ENV" ] || { echo "$APP_ENV missing or unreadable" >&2; exit 1; }
G="docker compose --env-file $ENV_FILE exec -T garage /garage"
CAPACITY="${GARAGE_CAPACITY:-40G}"

node=$($G node id -q | cut -d@ -f1)
if ! $G layout show | grep -q "$(printf '%.16s' "$node")"; then
  $G layout assign -z home -c "$CAPACITY" "$node"
  $G layout apply --version 1
fi
$G bucket info doot >/dev/null 2>&1 || $G bucket create doot
if ! $G key info doot-app >/dev/null 2>&1; then
  key_id=$(sed -n 's/^SPACES_KEY=//p' "$APP_ENV" | tail -1)
  secret=$(sed -n 's/^SPACES_SECRET=//p' "$APP_ENV" | tail -1)
  [ -n "$key_id" ] && [ -n "$secret" ] || { echo "SPACES_KEY/SPACES_SECRET missing in $APP_ENV" >&2; exit 1; }
  $G key import --yes -n doot-app "$key_id" "$secret" >/dev/null
  echo "app key imported"
fi
$G bucket allow --read --write --owner doot --key doot-app >/dev/null
$G bucket website --allow doot >/dev/null
echo "garage ready"
