#!/usr/bin/env bash
# Start Postgres (if needed) and Next.js for a verification run. Records only what this script started.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$ROOT/../../.." && pwd)"
RUN="$ROOT/run"
URL="${VERIFY_URL:-http://127.0.0.1:3000}"
mkdir -p "$RUN"
PIDFILE="$RUN/dev.pid"
LOG="$RUN/dev.log"

if [[ -f "$PIDFILE" ]] && kill -0 "$(tr -d '[:space:]' <"$PIDFILE")" 2>/dev/null; then
  echo "launch: already running pid $(cat "$PIDFILE")"
  exit 0
fi

cd "$REPO"

postgres_ready() {
  (echo >/dev/tcp/127.0.0.1/5432) 2>/dev/null || return 1
  if command -v pg_isready >/dev/null 2>&1; then
    pg_isready -h localhost -p 5432 -U kompyutah -d kompyutah >/dev/null 2>&1
  else
    docker compose -p kompyutah exec -T postgres pg_isready -U kompyutah -d kompyutah >/dev/null 2>&1
  fi
}

if ! postgres_ready; then
  echo "launch: starting compose postgres"
  docker compose -p kompyutah up -d postgres
  echo started >"$RUN/compose.started"
  for _ in $(seq 1 30); do
    postgres_ready && break
    sleep 1
  done
  postgres_ready || { echo "launch: postgres did not become ready" >&2; exit 1; }
fi

mise exec -- pnpm db:migrate

echo "launch: starting next dev"
# New session so the dev process survives after this script exits. Cleanup kills this pid.
python3 -c 'import os, sys; os.setsid(); os.execvp(sys.argv[1], sys.argv[1:])' \
  mise exec -- pnpm dev >"$LOG" 2>&1 < /dev/null &
echo $! >"$PIDFILE"

for _ in $(seq 1 90); do
  if curl -sf -o /dev/null --max-time 2 "$URL/"; then
    echo "launch: ready $URL pid $(cat "$PIDFILE") log $LOG"
    exit 0
  fi
  if ! kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
    echo "launch: dev process exited" >&2
    tail -n 40 "$LOG" >&2 || true
    exit 1
  fi
  sleep 2
done

echo "launch: timed out waiting for $URL" >&2
tail -n 40 "$LOG" >&2 || true
exit 1
