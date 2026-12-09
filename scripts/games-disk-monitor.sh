#!/usr/bin/env bash
set -euo pipefail

df_bin=${GAMES_DF_BIN:-df}
logger_bin=${GAMES_LOGGER_BIN:-logger}
df_output=$("$df_bin" -Pk --output=avail,pcent /) || {
  echo "Invalid disk usage data (df-output): df could not read /" >&2
  exit 2
}
df_values=$(printf '%s\n' "$df_output" | awk 'NR == 2 { print $1, $2 }')
if [[ -z "$df_values" ]]; then
  echo "Invalid disk usage data (df-output): no filesystem data row was returned" >&2
  exit 2
fi
read -r available_kib capacity_percent <<<"$df_values"

if [[ ! "$available_kib" =~ ^[0-9]+$ ]]; then
  echo "Invalid disk usage data (available-space): expected integer KiB" >&2
  exit 2
fi
if [[ ! "$capacity_percent" =~ ^[0-9]{1,3}%$ ]]; then
  echo "Invalid disk usage data (usage-percent): expected an integer percent" >&2
  exit 2
fi

capacity=${capacity_percent%%%}
if (( 10#$capacity > 100 )); then
  echo "Invalid disk usage data (usage-percent): value exceeds 100%" >&2
  exit 2
fi
available_mib=$((10#$available_kib / 1024))
capacity=$((10#$capacity))
message="Games host root disk: ${capacity}% used, ${available_mib} MiB available"

if (( capacity >= 90 || available_mib < 8192 )); then
  "$logger_bin" -p user.warning -t games-disk-monitor "$message; critical threshold reached. Build cache cleanup is deployment-scoped; inspect host disk before further builds."
elif (( capacity >= 80 || available_mib < 16384 )); then
  "$logger_bin" -p user.notice -t games-disk-monitor "$message; warning threshold reached."
else
  "$logger_bin" -p user.info -t games-disk-monitor "$message"
fi
printf '%s\n' "$message"
