#!/usr/bin/env bash
# Production safety for the burner wallet, as a user sees it: build the web app for
# production with NEXT_PUBLIC_KOMP_BURNER=1, start it on PROD_PORT (default 3002),
# drive the connect dialog in real Chromium (browser/burner-prod.mjs), and stop the
# server again. Run on the app machine while the stack is up (it uses the same
# Postgres, mail capture and payment service). `next dev` keeps running: it builds
# into .next/dev, the production build into .next.
#   bash prod-burner.sh
set -euo pipefail

# shellcheck disable=SC1091
source "$(dirname "$0")/stack-env.sh"
cd "$REPO"

PORT="${PROD_PORT:-3002}"
export KOMPYUTAH_ORIGIN="http://localhost:$PORT"
export NEXT_PUBLIC_APP_URL="$KOMPYUTAH_ORIGIN" BETTER_AUTH_URL="$KOMPYUTAH_ORIGIN"
export NEXT_PUBLIC_KOMP_BURNER=1
pidfile="$RUN/prod-web.pid"

stop() {
  [[ -f "$pidfile" ]] || return 0
  local pid
  pid="$(tr -d '[:space:]' <"$pidfile")"
  kill -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true
  rm -f "$pidfile"
  echo "prod-burner: stopped the production server pid $pid"
}
trap stop EXIT

echo "prod-burner: building with NEXT_PUBLIC_KOMP_BURNER=1 (log run/prod-build.log)"
"${NODE_RUN[@]}" pnpm --dir apps/web build >"$RUN/prod-build.log" 2>&1 \
  || { tail -n 30 "$RUN/prod-build.log" >&2; exit 1; }
setsid "${NODE_RUN[@]}" pnpm --dir apps/web start -p "$PORT" >"$RUN/prod-web.log" 2>&1 </dev/null &
echo $! >"$pidfile"
for _ in $(seq 1 60); do
  curl -sf -o /dev/null --max-time 3 "$KOMPYUTAH_ORIGIN/" && break
  sleep 2
done
curl -sf -o /dev/null --max-time 3 "$KOMPYUTAH_ORIGIN/" \
  || { tail -n 30 "$RUN/prod-web.log" >&2; echo "prod-burner: server did not answer" >&2; exit 1; }
echo "prod-burner: production server on $KOMPYUTAH_ORIGIN"
bash "$SKILL/scripts/drive.sh" burner-prod
