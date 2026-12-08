#!/usr/bin/env bash
set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$repo_root"

git fetch --no-tags origin main
target=${1:-$(git rev-parse origin/main)}
if [[ ! "$target" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Expected a full 40-character commit SHA from origin/main" >&2
  exit 2
fi
git merge-base --is-ancestor "$target" origin/main || {
  echo "Refusing to deploy a commit that is not on origin/main" >&2
  exit 2
}

deploy_host=${GAMES_DEPLOY_HOST:-pike@192.168.1.91}
deploy_key=${GAMES_DEPLOY_KEY:-$HOME/.ssh/id_ed25519_pikeserv1_fleet}
ssh -i "$deploy_key" -o BatchMode=yes "$deploy_host" "sh -s -- '$target'" <<'REMOTE'
set -eu
target=$1
cd /data/games/src
test -z "$(git status --porcelain)" || {
  echo "Deployment checkout has local changes; refusing to overwrite them" >&2
  exit 1
}
git fetch --no-tags origin main
git merge-base --is-ancestor "$target" origin/main || {
  echo "Target is no longer on origin/main" >&2
  exit 1
}
git checkout --detach "$target"
short=$(git rev-parse --short "$target")
cd docker/selfhost
docker compose --env-file .env exec -T -u node -e SNAPSHOT_LABEL="$short" app \
  node --input-type=module < ../predeploy-snapshot.mjs
GAMES_APP_TAG="$short" docker compose --env-file .env build app
GAMES_APP_TAG="$short" docker compose --env-file .env up -d --no-deps app
test "$(docker inspect games-app-1 --format '{{.Config.Image}}')" = "games-app:$short"
curl --fail --silent --show-error --retry 20 --retry-delay 3 \
  http://192.168.1.91/api/ready >/dev/null
echo "Games deployed and ready at $target"
REMOTE
