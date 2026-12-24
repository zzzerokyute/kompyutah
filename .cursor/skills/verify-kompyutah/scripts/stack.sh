#!/usr/bin/env bash
# Bring the real Kompyutah stack up or down on this machine.
#   bash stack.sh up      start the parts in STACK_PARTS that are not already up
#   bash stack.sh down    stop only what an earlier `up` on this machine started
#   bash stack.sh status  list what this machine's launch recorded
# Every pid and compose service this script starts is recorded under run/.
set -euo pipefail

# shellcheck disable=SC1091
source "$(dirname "$0")/stack-env.sh"
cd "$REPO"

log() { echo "stack: $*"; }
die() { echo "stack: $*" >&2; exit 1; }

COMPOSE=(docker compose -p kompyutah -f "$REPO/compose.yaml")
SERVICES="${STACK_SERVICES:-postgres nats vault rustfs}"

alive() { [[ -f "$1" ]] && kill -0 "$(tr -d '[:space:]' <"$1")" 2>/dev/null; }

# Start a command in its own session so it outlives this script. Record its pid.
detach() {
  local name="$1"
  shift
  local pidfile="$RUN/$name.pid" logfile="$RUN/$name.log"
  if alive "$pidfile"; then
    log "$name already running pid $(cat "$pidfile")"
    return 0
  fi
  if command -v setsid >/dev/null 2>&1; then
    setsid "$@" >"$logfile" 2>&1 </dev/null &
  else
    python3 -c 'import os, sys; os.setsid(); os.execvp(sys.argv[1], sys.argv[1:])' "$@" >"$logfile" 2>&1 </dev/null &
  fi
  echo $! >"$pidfile"
  log "$name pid $! log $logfile"
}

# Connect with a 2 s bound. A firewall that drops packets would hang /dev/tcp for minutes,
# and BSD and GNU nc disagree on the timeout flag.
tcp_open() {
  (exec 3<>"/dev/tcp/$1/$2") 2>/dev/null &
  local pid=$!
  for _ in $(seq 1 20); do
    if ! kill -0 "$pid" 2>/dev/null; then
      wait "$pid"
      return $?
    fi
    sleep 0.1
  done
  kill "$pid" 2>/dev/null
  wait "$pid" 2>/dev/null
  return 1
}

wait_http() {
  local name="$1" url="$2" tries="${3:-60}" pidfile="$RUN/$1.pid"
  for _ in $(seq 1 "$tries"); do
    if curl -sf -o /dev/null --max-time 3 "$url"; then
      log "$name ready at $url"
      return 0
    fi
    if [[ -f "$pidfile" ]] && ! alive "$pidfile"; then
      tail -n 40 "$RUN/$name.log" >&2 || true
      die "$name exited"
    fi
    sleep 2
  done
  tail -n 40 "$RUN/$name.log" >&2 || true
  die "$name not ready at $url"
}

stop_pid() {
  local pidfile="$1" pid
  [[ -f "$pidfile" ]] || return 0
  pid="$(tr -d '[:space:]' <"$pidfile")"
  if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
    # The pid leads its own session (detach). Signal that process group, then the pid.
    kill -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true
    for _ in $(seq 1 40); do
      kill -0 "$pid" 2>/dev/null || break
      sleep 0.25
    done
    kill -9 -- "-$pid" 2>/dev/null || kill -9 "$pid" 2>/dev/null || true
    log "stopped $(basename "$pidfile" .pid) pid $pid"
  fi
  rm -f "$pidfile"
}

infra_up() {
  local running started=()
  running="$("${COMPOSE[@]}" ps --status running --services 2>/dev/null || true)"
  for svc in $SERVICES; do
    if grep -qx "$svc" <<<"$running"; then
      log "compose $svc already running, not ours"
    else
      started+=("$svc")
    fi
  done
  if ((${#started[@]})); then
    "${COMPOSE[@]}" up -d --wait "${started[@]}"
    printf '%s\n' "${started[@]}" >>"$RUN/infra-compose.started"
    log "compose started ${started[*]}"
  fi
  # Some Docker setups (Docker Desktop style VMs) publish ports on loopback only.
  # A split app machine then cannot reach them, so forward the LAN address to loopback.
  if [[ "$STACK_SPLIT" == "1" && "$STACK_INFRA_HOST" != "127.0.0.1" ]]; then
    local specs=()
    for port in 5432 4222 8222; do
      if ! tcp_open "$STACK_INFRA_HOST" "$port"; then
        specs+=("$STACK_INFRA_HOST:$port=127.0.0.1:$port")
      fi
    done
    if ((${#specs[@]})); then
      detach infra-forward "${NODE_RUN[@]}" node "$SKILL/scripts/tcp-forward.mjs" "${specs[@]}"
      sleep 2
      alive "$RUN/infra-forward.pid" || { cat "$RUN/infra-forward.log" >&2; die "forwarder exited"; }
    fi
  fi
  {
    echo "STACK_INFRA_HOST=$STACK_INFRA_HOST"
  } >"$RUN/infra.env"
}

agent_up() {
  msb doctor >"$RUN/agent-msb-doctor.log" 2>&1 || {
    cat "$RUN/agent-msb-doctor.log" >&2
    die "msb doctor failed"
  }
  if ! msb image ls 2>/dev/null | grep -q "${MICROSANDBOX_DESKTOP_IMAGE%%:*}"; then
    die "msb has no ${MICROSANDBOX_DESKTOP_IMAGE}. Run scripts/desktop-image.sh once."
  fi
  HOST_AGENT_RUNTIME=microsandbox HEALTH_PORT=3010 \
    detach agent-host-agent "${NODE_RUN[@]}" node --experimental-strip-types \
    --import ./scripts/register-ts-hooks.mjs apps/host-agent/src/main.ts
  wait_http agent-host-agent "http://127.0.0.1:3010/healthz" 60
}

app_up() {
  "${NODE_RUN[@]}" pnpm db:migrate >"$RUN/app-migrate.log" 2>&1 || {
    tail -n 40 "$RUN/app-migrate.log" >&2
    die "db:migrate failed against $STACK_INFRA_HOST"
  }
  log "migrated"
  VAULT_MASTER_KEY="$STACK_VAULT_MASTER_KEY" detach app-vault "${NODE_RUN[@]}" node --experimental-strip-types \
    --import ./scripts/register-ts-hooks.mjs apps/vault/src/main.ts
  HEALTH_PORT=3011 detach app-scheduler "${NODE_RUN[@]}" node --experimental-strip-types \
    --import ./scripts/register-ts-hooks.mjs apps/scheduler/src/main.ts
  detach app-realtime "${NODE_RUN[@]}" node --experimental-strip-types \
    --import ./scripts/register-ts-hooks.mjs apps/realtime/src/main.ts
  detach app-web "${NODE_RUN[@]}" pnpm dev
  wait_http app-vault "$STACK_VAULT_HEALTH" 60
  wait_http app-scheduler "$STACK_SCHEDULER_HEALTH" 60
  wait_http app-realtime "${NEXT_PUBLIC_REALTIME_URL%/}/healthz" 60
  wait_http app-web "$KOMPYUTAH_ORIGIN/" 120
}

case "${1:-up}" in
  up)
    log "parts: $STACK_PARTS (infra host $STACK_INFRA_HOST)"
    has_part infra && infra_up
    has_part agent && agent_up
    has_part app && app_up
    log "up. Next: bash $(dirname "$0")/stack-doctor.sh"
    ;;
  down)
    # Guests booted during this launch, recorded by msb-proof.sh. Stopped, not removed:
    # the disk stays so the desktop row can resume it.
    if has_part agent && [[ -f "$RUN/agent-sandboxes.started" ]]; then
      while IFS= read -r id; do
        [[ -n "$id" ]] && msb stop "$id" >/dev/null 2>&1 && log "msb stopped $id"
      done <"$RUN/agent-sandboxes.started"
      rm -f "$RUN/agent-sandboxes.started"
    fi
    for part in app agent infra; do
      has_part "$part" || continue
      for pidfile in "$RUN/$part"-*.pid; do
        [[ -e "$pidfile" ]] && stop_pid "$pidfile"
      done
    done
    if has_part infra && [[ -f "$RUN/infra-compose.started" ]]; then
      # macOS ships bash 3.2: no mapfile.
      ours="$(sort -u "$RUN/infra-compose.started" | tr '\n' ' ')"
      # shellcheck disable=SC2086
      "${COMPOSE[@]}" stop $ours
      rm -f "$RUN/infra-compose.started"
      log "compose stopped $ours"
    fi
    log "down. Artifacts kept under $ARTIFACTS"
    ;;
  status)
    log "parts: $STACK_PARTS"
    for part in infra agent app; do
      has_part "$part" || continue
      for pidfile in "$RUN/$part"-*.pid; do
        [[ -e "$pidfile" ]] || continue
        if alive "$pidfile"; then state=alive; else state=dead; fi
        echo "  $(basename "$pidfile" .pid) pid $(cat "$pidfile") $state"
      done
    done
    if has_part infra && [[ -f "$RUN/infra-compose.started" ]]; then
      echo "  compose: $(sort -u "$RUN/infra-compose.started" | tr '\n' ' ')"
    fi
    if has_part agent && [[ -f "$RUN/agent-sandboxes.started" ]]; then
      echo "  sandboxes: $(tr '\n' ' ' <"$RUN/agent-sandboxes.started")"
    fi
    ;;
  *) die "usage: stack.sh up|down|status" ;;
esac
