#!/bin/sh
set -eu

# Two schedulers and one control process, from the repo root:
# DATABASE_URL=postgres://kompyutah:kompyutah@localhost:5432/kompyutah DESKTOP_IDLE_MS=1000 DESKTOP_RECONCILE_MS=400 node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs apps/scheduler/src/main.ts
# Run that command in two terminals. Then run:
# DATABASE_URL=postgres://kompyutah:kompyutah@localhost:5432/kompyutah node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs apps/scheduler/src/control.ts

mode="${1:-fake}"
if [ "$mode" = "microsandbox" ]; then
  msb doctor
  export REALTIME_VNC=dial
else
  export REALTIME_VNC=fake
fi

pids=""
vault_pid=""
cleanup() {
  for pid in $pids $vault_pid; do
    kill "$pid" 2>/dev/null || true
  done
}
trap cleanup EXIT
trap 'cleanup; exit 1' INT TERM

if [ -z "${DATABASE_URL:-}" ] && [ -f .env ]; then
  DATABASE_URL=$(grep -E '^DATABASE_URL=' .env | head -n 1 | cut -d= -f2-)
  DATABASE_URL=$(printf '%s' "$DATABASE_URL" | tr -d '\r"'"'"'')
  export DATABASE_URL
fi

vault_master_key="${VAULT_MASTER_KEY:-}"
vault_key_ring="${VAULT_KEY_RING:-}"
unset VAULT_MASTER_KEY VAULT_KEY_RING

HOST_AGENT_RUNTIME="$mode" node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs apps/host-agent/src/main.ts &
pids="$pids $!"
VAULT_MASTER_KEY="$vault_master_key" VAULT_KEY_RING="$vault_key_ring" node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs apps/vault/src/main.ts &
vault_pid=$!
node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs apps/scheduler/src/main.ts &
pids="$pids $!"
node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs apps/realtime/src/main.ts &
pids="$pids $!"
pnpm dev &
pids="$pids $!"

while true; do
  for pid in $pids; do
    if ! kill -0 "$pid" 2>/dev/null; then
      exit 1
    fi
  done
  if [ -n "$vault_pid" ] && ! kill -0 "$vault_pid" 2>/dev/null; then
    vault_pid=""
    echo "dev: the vault service is not running (see its error above). Vault features are unavailable. The rest of the stack keeps running." >&2
  fi
  sleep 0.5
done
