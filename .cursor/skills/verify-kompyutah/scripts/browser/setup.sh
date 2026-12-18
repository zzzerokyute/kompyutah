#!/usr/bin/env bash
# Install playwright-core into run/pw (gitignored) and make sure its Chromium build exists.
# PLAYWRIGHT_VERSION must match a Chromium build in ~/.cache/ms-playwright, or one is downloaded.
set -euo pipefail

SKILL="$(cd "$(dirname "$0")/../.." && pwd)"
PW="$SKILL/run/pw"
VERSION="${PLAYWRIGHT_VERSION:-1.66.1}"
STACK_NODE="${STACK_NODE-mise x node@22 --}"
read -r -a NODE_RUN <<<"$STACK_NODE"

mkdir -p "$PW"
[[ -f "$PW/package.json" ]] || echo '{"name":"verify-kompyutah-pw","private":true}' >"$PW/package.json"
if [[ ! -d "$PW/node_modules/playwright-core" ]]; then
  "${NODE_RUN[@]}" npm install --prefix "$PW" --no-audit --no-fund "playwright-core@$VERSION"
fi
"${NODE_RUN[@]}" node "$PW/node_modules/playwright-core/cli.js" install chromium
echo "browser-setup: playwright-core $VERSION in $PW"
