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

status=0
node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs \
  "$SKILL/scripts/db-verify.mjs" || status=$?

if [[ -z "${HELP_TEST_DATABASE_URL:-}" ]]; then
  echo "SKIP approval consume: set HELP_TEST_DATABASE_URL to a throwaway, migrated database" >&2
else
  node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs \
    --test packages/desktop/src/human-help-db.live.test.ts || status=$?
fi
exit "$status"
