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
deploy_stage=application
trap 'status=$?; if [ "$status" -ne 0 ]; then printf "DEPLOYMENT_STAGE=%s FAILED exit=%s\\n" "$deploy_stage" "$status" >&2; fi' 0
cd /data/games/src
test -z "$(git status --porcelain)" || {
  echo "Deployment checkout has local changes; refusing to overwrite them" >&2
  exit 1
}
bind_ip=$(sed -n 's/^GAMES_HTTP_BIND=//p' docker/selfhost/.env | head -n 1)
case "$bind_ip" in
  10.*|192.168.*) ;;
  172.*)
    second_octet=${bind_ip#172.}
    second_octet=${second_octet%%.*}
    case "$second_octet" in
      1[6-9]|2[0-9]|3[01]) ;;
      *) echo "GAMES_HTTP_BIND must be an RFC1918 LAN IPv4 address" >&2; exit 1 ;;
    esac
    ;;
  *) echo "GAMES_HTTP_BIND must be an RFC1918 LAN IPv4 address" >&2; exit 1 ;;
esac
ip -o -4 addr show scope global | awk -v expected="$bind_ip" '{ split($4, address, "/"); if (address[1] == expected) found = 1 } END { exit !found }' || {
  echo "GAMES_HTTP_BIND ($bind_ip) is not assigned to this deployment host" >&2
  exit 1
}
git fetch --no-tags origin main
git merge-base --is-ancestor "$target" origin/main || {
  echo "Target is no longer on origin/main" >&2
  exit 1
}
echo "Docker build cache before cleanup:"
docker buildx du || true
# Cap only BuildKit's reclaimable cache. Images, containers, volumes, snapshots,
# application data and Garage backups are deliberately outside this cleanup.
docker buildx prune --max-used-space 8gb --min-free-space 12gb --force
root_available_kib=$(df -Pk / | awk 'NR == 2 { print $4 }')
printf 'Root filesystem free before build: %s MiB\n' "$((root_available_kib / 1024))"
if (( root_available_kib < 8 * 1024 * 1024 )); then
  echo "Less than 8 GiB remains on / after BuildKit cache cleanup; refusing to build." >&2
  exit 1
fi
previous=$(git rev-parse HEAD)
git checkout --detach "$target"
short=$(git rev-parse --short "$target")
cd docker/selfhost
docker compose --env-file .env exec -T -u node -e SNAPSHOT_LABEL="$short" app \
  node --input-type=module < ../predeploy-snapshot.mjs
# The relay is reachable only through the authorization gateway: build both images and
# roll the gateway before the app that depends on it.
GAMES_APP_TAG="$short" docker compose --env-file .env build app relay-gateway
docker buildx prune --max-used-space 8gb --min-free-space 12gb --force
root_available_kib=$(df -Pk / | awk 'NR == 2 { print $4 }')
printf 'Root filesystem free after cache retention: %s MiB\n' "$((root_available_kib / 1024))"
GAMES_APP_TAG="$short" docker compose --env-file .env up -d --no-deps relay-gateway
GAMES_APP_TAG="$short" docker compose --env-file .env up -d --no-deps app
test "$(docker inspect games-app-1 --format '{{.Config.Image}}')" = "games-app:$short"
test "$(docker inspect games-relay-gateway-1 --format '{{.Config.Image}}')" = "games-relay-gateway:$short"
# Caddy reads its config only at start (admin API off): recreate it when it changed.
if ! git diff --quiet "$previous" "$target" -- Caddyfile; then
  docker compose --env-file .env up -d --no-deps --force-recreate caddy
fi
curl --fail --silent --show-error --retry 20 --retry-delay 3 \
  http://192.168.1.91/api/ready >/dev/null
echo "APPLICATION_DEPLOYMENT_STATUS=success commit=$target"
deploy_stage=auxiliary-monitoring
run_auxiliary_step() {
  step=$1
  shift
  if "$@"; then
    return 0
  else
    status=$?
    echo "AUXILIARY_MONITORING_STEP_FAILED=$step exit=$status" >&2
    return "$status"
  fi
}
if run_auxiliary_step 'install service unit' sudo -n install -m 0644 /data/games/src/docker/selfhost/games-disk-monitor.service /etc/systemd/system/games-disk-monitor.service \
  && run_auxiliary_step 'install timer unit' sudo -n install -m 0644 /data/games/src/docker/selfhost/games-disk-monitor.timer /etc/systemd/system/games-disk-monitor.timer \
  && run_auxiliary_step 'reload systemd units' sudo -n systemctl daemon-reload \
  && run_auxiliary_step 'enable monitor timer' sudo -n systemctl enable --now games-disk-monitor.timer \
  && run_auxiliary_step 'run disk monitor' sudo -n systemctl start games-disk-monitor.service; then
  echo "AUXILIARY_MONITORING_STATUS=success"
else
  echo "APPLICATION_DEPLOYMENT_STATUS=success commit=$target"
  echo "AUXILIARY_MONITORING_STATUS=failed; application and gateway remain deployed and ready" >&2
  exit 3
fi
echo "Games deployed and ready at $target"
REMOTE
