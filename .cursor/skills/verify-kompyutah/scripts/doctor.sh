#!/usr/bin/env bash
# Read-only check: is this Kompyutah instance worth driving?
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$ROOT/../../.." && pwd)"
URL="${VERIFY_URL:-http://127.0.0.1:3000}"
PIDFILE="${VERIFY_PIDFILE:-$ROOT/run/dev.pid}"
PORT="${VERIFY_PORT:-3000}"

fail() {
  echo "doctor: $*" >&2
  exit 1
}

if [[ "${VERIFY_SKIP_DB:-}" != "1" ]]; then
  if ! (echo >/dev/tcp/127.0.0.1/"${PGPORT:-5432}") 2>/dev/null; then
    fail "postgres is not accepting connections on 127.0.0.1:${PGPORT:-5432}"
  fi
  if command -v pg_isready >/dev/null 2>&1; then
    pg_isready -h "${PGHOST:-localhost}" -p "${PGPORT:-5432}" -U "${PGUSER:-kompyutah}" -d "${PGDATABASE:-kompyutah}" >/dev/null \
      || fail "pg_isready failed"
  else
    (cd "$REPO" && docker compose -p kompyutah exec -T postgres pg_isready -U "${PGUSER:-kompyutah}" -d "${PGDATABASE:-kompyutah}") >/dev/null \
      || fail "postgres health check inside compose failed"
  fi
fi

is_under() {
  local current="$1" ancestor="$2" guard=0
  while [[ -n "$current" && "$current" != "0" && "$current" != "1" && $guard -lt 30 ]]; do
    if [[ "$current" == "$ancestor" ]]; then
      return 0
    fi
    current="$(ps -o ppid= -p "$current" 2>/dev/null | tr -d '[:space:]')"
    guard=$((guard + 1))
  done
  [[ "$current" == "$ancestor" ]]
}

if [[ -f "$PIDFILE" ]]; then
  pid="$(tr -d '[:space:]' <"$PIDFILE")"
  if [[ -z "$pid" ]] || ! kill -0 "$pid" 2>/dev/null; then
    fail "pidfile $PIDFILE is not a live process"
  fi
  if command -v lsof >/dev/null 2>&1; then
    listeners="$(lsof -nP -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | awk 'NR>1 {print $2}' | sort -u)"
    owned=0
    while IFS= read -r listener; do
      [[ -z "$listener" ]] && continue
      if is_under "$listener" "$pid"; then
        owned=1
        break
      fi
    done <<<"$listeners"
    if [[ "$owned" != "1" ]]; then
      fail "pid $pid does not own the listener on port $PORT"
    fi
  fi
fi

body="$(mktemp)"
trap 'rm -f "$body"' EXIT
code="$(curl -sS -o "$body" -w '%{http_code}' --max-time 10 "$URL/" || true)"
if [[ "$code" != "200" ]]; then
  fail "GET $URL/ returned ${code:-no response}"
fi
if ! grep -q "kompyutah" "$body"; then
  fail "GET $URL/ body does not contain kompyutah"
fi

echo "doctor: ok $URL pidfile=${PIDFILE}"
