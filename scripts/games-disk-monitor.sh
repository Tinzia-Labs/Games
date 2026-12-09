#!/usr/bin/env bash
set -euo pipefail

read -r _ _ _ _ available_kib capacity _ < <(df -Pk / | awk 'NR == 2 {print $1, $2, $3, $4, $5, $6}')
available_mib=$((available_kib / 1024))
capacity=${capacity%%%}
message="Games host root disk: ${capacity}% used, ${available_mib} MiB available"

if (( capacity >= 90 || available_mib < 8192 )); then
  logger -p user.warning -t games-disk-monitor "$message; critical threshold reached. Build cache cleanup is deployment-scoped; inspect host disk before further builds."
elif (( capacity >= 80 || available_mib < 16384 )); then
  logger -p user.notice -t games-disk-monitor "$message; warning threshold reached."
else
  logger -p user.info -t games-disk-monitor "$message"
fi
printf '%s\n' "$message"
