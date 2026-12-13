#!/usr/bin/env bash
# Stop only the dev process this skill started. Leave proof artifacts in place.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$ROOT/../../.." && pwd)"
RUN="$ROOT/run"
PIDFILE="$RUN/dev.pid"

if [[ -f "$PIDFILE" ]]; then
  pid="$(tr -d '[:space:]' <"$PIDFILE")"
  if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
    # Kill the recorded pid and its children. Do not match by process name.
    pkill -P "$pid" 2>/dev/null || true
    kill "$pid" 2>/dev/null || true
    for _ in $(seq 1 20); do
      kill -0 "$pid" 2>/dev/null || break
      sleep 0.25
    done
    if kill -0 "$pid" 2>/dev/null; then
      kill -9 "$pid" 2>/dev/null || true
    fi
  fi
  rm -f "$PIDFILE"
  echo "cleanup: stopped pid $pid"
else
  echo "cleanup: no pidfile"
fi

if [[ -f "$RUN/compose.started" ]]; then
  (cd "$REPO" && docker compose -p kompyutah stop postgres)
  rm -f "$RUN/compose.started"
  echo "cleanup: stopped postgres this run started"
fi

echo "cleanup: artifacts kept under $ROOT/artifacts"
