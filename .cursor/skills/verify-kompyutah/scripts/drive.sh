#!/usr/bin/env bash
# Run a real-browser driver with the stack env.
#   bash drive.sh <case>
# Cases: plan, desktop-msb, billing-komp, komp-short, komp-no-gas, komp-allowance,
# komp-reorg, paid-limits, billing-card. burner-prod runs through prod-burner.sh.
set -euo pipefail

# shellcheck disable=SC1091
source "$(dirname "$0")/stack-env.sh"
name="${1:?driver name: see the cases at the top of drive.sh}"
shift
script="$SKILL/scripts/browser/$name.mjs"
[[ -f "$script" ]] || { echo "drive: no driver $script" >&2; exit 2; }
[[ -d "$SKILL/run/pw/node_modules/playwright-core" || -n "${PLAYWRIGHT_CORE:-}" ]] \
  || bash "$SKILL/scripts/browser/setup.sh"
cd "$REPO"
exec "${NODE_RUN[@]}" node "$script" "$@"
