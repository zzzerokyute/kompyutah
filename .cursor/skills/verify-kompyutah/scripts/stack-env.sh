# Sourced by stack.sh and stack-doctor.sh. Sets the env every stack process reads.
# Nothing here is a secret or an address: secrets are generated into run/ and the
# infra address is discovered (or taken from STACK_INFRA_HOST).

SKILL="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO="$(cd "$SKILL/../../.." && pwd)"
RUN="${STACK_RUN_DIR:-$SKILL/run}"
ARTIFACTS="$SKILL/artifacts"
mkdir -p "$RUN" "$ARTIFACTS"

# Which pieces this machine runs.
#   infra  Docker services from compose.yaml (postgres, nats, vault, rustfs)
#   agent  host-agent with HOST_AGENT_RUNTIME=microsandbox (needs msb)
#   app    db:migrate, scheduler, realtime, web
# Default: a machine with docker and msb runs "infra agent", anything else runs "app".
# One machine that has all three runs STACK_PARTS="infra agent app".
if [[ -z "${STACK_PARTS:-}" ]]; then
  if command -v docker >/dev/null 2>&1 && command -v msb >/dev/null 2>&1; then
    STACK_PARTS="infra agent"
  else
    STACK_PARTS="app"
  fi
fi
has_part() { [[ " $STACK_PARTS " == *" $1 "* ]]; }

# Node 22 is what the Dockerfiles use. Override with STACK_NODE="" to use PATH node.
STACK_NODE="${STACK_NODE-mise x node@22 --}"
read -r -a NODE_RUN <<<"$STACK_NODE"

lan_address() {
  local iface addr
  if [[ "$(uname -s)" == "Darwin" ]]; then
    iface="$(route -n get default 2>/dev/null | awk '/interface:/ {print $2}')"
    [[ -n "$iface" ]] && addr="$(ipconfig getifaddr "$iface" 2>/dev/null || true)"
  else
    addr="$(ip route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") print $(i + 1)}' | head -n 1)"
  fi
  echo "${addr:-127.0.0.1}"
}

# The infra machine writes run/infra.env when it comes up. A split app machine
# reads it from its mirror of this folder (see scripts/mirror.sh), or takes
# STACK_INFRA_HOST from the environment.
if [[ -z "${STACK_INFRA_HOST:-}" ]]; then
  if has_part infra || has_part agent; then
    if has_part app; then
      STACK_INFRA_HOST=127.0.0.1
    else
      STACK_INFRA_HOST="$(lan_address)"
    fi
  elif [[ -f "$RUN/infra.env" ]]; then
    # shellcheck disable=SC1091
    source "$RUN/infra.env"
  fi
fi
STACK_INFRA_HOST="${STACK_INFRA_HOST:-127.0.0.1}"
# The machine that runs the Docker services talks to them on loopback. Others use the infra host.
if has_part infra; then SVC_HOST=127.0.0.1; else SVC_HOST="$STACK_INFRA_HOST"; fi

# Per-launch secrets, kept in run/ (gitignored, mode 600). Env wins.
secret_file="$RUN/secrets.env"
if [[ ! -f "$secret_file" ]]; then
  umask 077
  {
    echo "STACK_AUTH_SECRET=$(openssl rand -hex 32)"
    echo "STACK_MAIL_TOKEN=$(openssl rand -hex 24)"
    echo "STACK_VAULT_TOKEN=$(openssl rand -hex 24)"
    echo "STACK_VAULT_MASTER_KEY=$(openssl rand -base64 32)"
  } >"$secret_file"
fi
# shellcheck disable=SC1090
source "$secret_file"
if [[ -z "${STACK_VAULT_TOKEN:-}" ]]; then
  STACK_VAULT_TOKEN="$(openssl rand -hex 24)"
  echo "STACK_VAULT_TOKEN=$STACK_VAULT_TOKEN" >>"$secret_file"
fi
if [[ -z "${STACK_VAULT_MASTER_KEY:-}" ]]; then
  STACK_VAULT_MASTER_KEY="$(openssl rand -base64 32)"
  echo "STACK_VAULT_MASTER_KEY=$STACK_VAULT_MASTER_KEY" >>"$secret_file"
fi

# Sibling skills, found only through env. Neither path is written here.
FORK_ENV=""
if [[ -n "${KOMPPAY_DIR:-}" && -f "$KOMPPAY_DIR/.cursor/skills/verify-komppay/run/fork.env" ]]; then
  FORK_ENV="$KOMPPAY_DIR/.cursor/skills/verify-komppay/run/fork.env"
  set -a
  # shellcheck disable=SC1090
  source "$FORK_ENV"
  set +a
fi

export NODE_ENV=development
# localhost, not 127.0.0.1: `next dev` serves its dev resources (HMR, and with it
# hydration) only to localhost unless next.config sets allowedDevOrigins. Both are
# secure contexts, which wallet code needs.
export KOMPYUTAH_ORIGIN="${KOMPYUTAH_ORIGIN:-http://localhost:3000}"
export NEXT_PUBLIC_APP_URL="${NEXT_PUBLIC_APP_URL:-$KOMPYUTAH_ORIGIN}"
export BETTER_AUTH_URL="${BETTER_AUTH_URL:-$KOMPYUTAH_ORIGIN}"
# Same host name as the app so the session cookie reaches realtime.
export NEXT_PUBLIC_REALTIME_URL="${NEXT_PUBLIC_REALTIME_URL:-http://localhost:3001}"
export BETTER_AUTH_SECRET="${BETTER_AUTH_SECRET:-$STACK_AUTH_SECRET}"
export DATABASE_URL="${DATABASE_URL:-postgres://kompyutah:kompyutah@$SVC_HOST:5432/kompyutah}"
export NATS_URL="${NATS_URL:-nats://$SVC_HOST:4222}"
export STACK_NATS_MONITOR="${STACK_NATS_MONITOR:-http://$SVC_HOST:8222}"
export STACK_HOST_AGENT_HEALTH="${STACK_HOST_AGENT_HEALTH:-http://$( has_part agent && echo 127.0.0.1 || echo "$STACK_INFRA_HOST"):3010/healthz}"
export STACK_SCHEDULER_HEALTH="${STACK_SCHEDULER_HEALTH:-http://127.0.0.1:3011/healthz}"
export VAULT_PORT="${VAULT_PORT:-3012}"
export VAULT_SERVICE_URL="${VAULT_SERVICE_URL:-http://127.0.0.1:$VAULT_PORT}"
export VAULT_SERVICE_TOKEN="${VAULT_SERVICE_TOKEN:-$STACK_VAULT_TOKEN}"
# Not exported: only the vault process gets the master key (see stack.sh app_up).
STACK_VAULT_MASTER_KEY="${VAULT_MASTER_KEY:-$STACK_VAULT_MASTER_KEY}"
unset VAULT_MASTER_KEY VAULT_KEY_RING
export STACK_VAULT_HEALTH="${STACK_VAULT_HEALTH:-${VAULT_SERVICE_URL%/}/healthz}"
export MAIL_CAPTURE=on
export MAIL_CAPTURE_TOKEN="${MAIL_CAPTURE_TOKEN:-$STACK_MAIL_TOKEN}"
export DESKTOP_RUNTIME=microsandbox
export REALTIME_VNC=dial
export MICROSANDBOX_DESKTOP_IMAGE="${MICROSANDBOX_DESKTOP_IMAGE:-kompyutah-desktop:local}"

# Split machines: the guest runs on the infra machine, so its noVNC port has to
# be reachable from the app machine. host-agent binds it to the infra LAN
# address and publishes that name on its capacity fact (host.vnc_host). Web and
# realtime keep MICROSANDBOX_VNC_HOST at loopback so the iframe stays on the app
# origin, and dial host.vnc_host. This is the internal-network shape in docs/deploy.md.
if has_part app && (has_part infra || has_part agent); then
  STACK_SPLIT=0
else
  STACK_SPLIT=1
fi
if has_part agent && [[ "$STACK_SPLIT" == "1" ]]; then
  export MICROSANDBOX_VNC_BIND="${MICROSANDBOX_VNC_BIND:-$STACK_INFRA_HOST}"
  export MICROSANDBOX_VNC_HOST="${MICROSANDBOX_VNC_HOST:-$STACK_INFRA_HOST}"
fi
# The web process checks /proc/meminfo on its own machine. On a split stack that
# is not the machine that boots the guest, so the check would measure the wrong host.
if has_part app && [[ "$STACK_SPLIT" == "1" ]]; then
  export DESKTOP_MEMORY_HEADROOM_MIB="${DESKTOP_MEMORY_HEADROOM_MIB:-0}"
fi

# Billing and chain. Empty payment env means billing is off (everyone is Free).
# With PAYMENT_SERVICE_DIR set, ask the sibling skill for its client env. Its script
# prints PAYMENT_SERVICE_URL and PAYMENT_SERVICE_TOKEN lines. Env set by hand wins.
if [[ -z "${PAYMENT_SERVICE_URL:-}" && -n "${PAYMENT_SERVICE_DIR:-}" ]]; then
  client_env="$PAYMENT_SERVICE_DIR/.cursor/skills/verify-payment-service/scripts/client-env.sh"
  if [[ -f "$client_env" ]]; then
    while IFS= read -r line; do
      case "$line" in
        PAYMENT_SERVICE_URL=* | PAYMENT_SERVICE_TOKEN=*) export "${line?}" ;;
      esac
    done < <(bash "$client_env" 2>/dev/null)
  fi
fi
export PAYMENT_SERVICE_URL="${PAYMENT_SERVICE_URL:-}"
export PAYMENT_SERVICE_TOKEN="${PAYMENT_SERVICE_TOKEN:-}"
export NEXT_PUBLIC_ROBINHOOD_RPC_URL="${NEXT_PUBLIC_ROBINHOOD_RPC_URL:-${FORK_RPC_URL:-}}"
# The burner wallet in the connect dialog. `next dev` only: a production build drops it.
export NEXT_PUBLIC_KOMP_BURNER="${NEXT_PUBLIC_KOMP_BURNER-1}"
export KOMPPAY_ADDRESS="${KOMPPAY_ADDRESS:-}"
export KOMP_TOKEN="${KOMP_TOKEN:-0x11582724a2ff273b156a88e349b453c6c4288ab4}"
