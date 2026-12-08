#!/bin/sh
# One-time Garage bootstrap for the Games stack: single-node layout, the "doot"
# bucket, an app key with read/write on it, and website mode (served ONLY via
# Caddy for doot/uploads/*). Writes SPACES_KEY/SPACES_SECRET into .env without
# printing the secret. Idempotent: re-running skips finished steps.
set -eu
cd "$(dirname "$0")"
[ -f .env ] || { echo ".env missing" >&2; exit 1; }
G="docker compose --env-file .env exec -T garage /garage"
CAPACITY="${GARAGE_CAPACITY:-40G}"

node=$($G node id -q | cut -d@ -f1)
if ! $G layout show | grep -q "$(printf '%.16s' "$node")"; then
  $G layout assign -z home -c "$CAPACITY" "$node"
  $G layout apply --version 1
fi
$G bucket info doot >/dev/null 2>&1 || $G bucket create doot
if ! $G key info doot-app >/dev/null 2>&1; then
  out=$($G key create doot-app)
  key_id=$(printf '%s\n' "$out" | awk -F': *' '/Key ID/{print $2; exit}')
  secret=$(printf '%s\n' "$out" | awk -F': *' '/Secret key/{print $2; exit}')
  [ -n "$key_id" ] && [ -n "$secret" ] || { echo "could not parse key output" >&2; exit 1; }
  tmp=$(mktemp); umask 077
  grep -v '^SPACES_KEY=\|^SPACES_SECRET=' .env > "$tmp"
  printf 'SPACES_KEY=%s\nSPACES_SECRET=%s\n' "$key_id" "$secret" >> "$tmp"
  cat "$tmp" > .env; rm -f "$tmp"
  echo "app key created and written to .env"
fi
$G bucket allow --read --write --owner doot --key doot-app
$G bucket website --allow doot
echo "garage ready"
