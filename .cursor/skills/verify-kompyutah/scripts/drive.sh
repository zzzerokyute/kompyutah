#!/usr/bin/env bash
# Run a real-browser driver with the stack env.
#   bash drive.sh desktop-msb | billing-komp | plan
set -euo pipefail

# shellcheck disable=SC1091
source "$(dirname "$0")/stack-env.sh"
name="${1:?driver name: desktop-msb, billing-komp, or plan}"
shift
script="$SKILL/scripts/browser/$name.mjs"
[[ -f "$script" ]] || { echo "drive: no driver $script" >&2; exit 2; }
[[ -d "$SKILL/run/pw/node_modules/playwright-core" || -n "${PLAYWRIGHT_CORE:-}" ]] \
  || bash "$SKILL/scripts/browser/setup.sh"
cd "$REPO"
exec "${NODE_RUN[@]}" node "$script" "$@"
