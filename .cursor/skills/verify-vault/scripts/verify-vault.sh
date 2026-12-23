#!/usr/bin/env bash
set -euo pipefail

SKILL="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO="$(cd "$SKILL/../../.." && pwd)"
cd "$REPO"

if [[ -f "$REPO/.env" ]]; then
  exported="$(export -p)"
  set -a
  # shellcheck disable=SC1091
  source "$REPO/.env"
  set +a
  eval "$exported"
fi

exec node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs \
  "$SKILL/scripts/verify-vault.mjs"
