#!/bin/sh
set -eu

mode="${1:-fake}"
if [ "$mode" = "microsandbox" ]; then
  msb doctor
fi

pids=""
cleanup() {
  for pid in $pids; do
    kill "$pid" 2>/dev/null || true
  done
}
trap cleanup EXIT
trap 'cleanup; exit 1' INT TERM

HOST_AGENT_RUNTIME="$mode" node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs apps/host-agent/src/main.ts &
pids="$pids $!"
node --env-file=.env --conditions=react-server --experimental-strip-types --import ./scripts/register-app.mjs apps/realtime/src/main.ts &
pids="$pids $!"
pnpm dev &
pids="$pids $!"

while true; do
  for pid in $pids; do
    if ! kill -0 "$pid" 2>/dev/null; then
      exit 1
    fi
  done
  sleep 0.5
done
