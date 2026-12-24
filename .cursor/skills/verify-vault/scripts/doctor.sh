#!/usr/bin/env bash
set -uo pipefail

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

VAULT_SERVICE_URL="${VAULT_SERVICE_URL:-http://127.0.0.1:3012}"
VAULT_SERVICE_URL="${VAULT_SERVICE_URL%/}"
VAULT_ADDR="${VAULT_ADDR:-http://127.0.0.1:8200}"
VAULT_ADDR="${VAULT_ADDR%/}"

failed=0
ok() { echo "ok    $1${2:+  $2}"; }
bad() { echo "FAIL  $1  $2"; failed=1; }
skip() { echo "skip  $1  $2"; }

code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 4 "$VAULT_SERVICE_URL/healthz" 2>/dev/null || true)"
if [[ "$code" == "200" ]]; then
  ok "vault /healthz" "$VAULT_SERVICE_URL"
else
  bad "vault /healthz" "returned ${code:-unreachable}"
fi

unauth="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 4 "$VAULT_SERVICE_URL/v1/users/doctor-probe/items" 2>/dev/null || true)"
if [[ "$unauth" == "401" ]]; then
  ok "vault auth gate" "unauthenticated returned 401"
else
  bad "vault auth gate" "expected 401, got ${unauth:-unreachable}"
fi

if [[ -z "${VAULT_SERVICE_TOKEN:-}" ]]; then
  bad "vault token" "VAULT_SERVICE_TOKEN is empty"
else
  auth="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 4 -H "Authorization: Bearer $VAULT_SERVICE_TOKEN" "$VAULT_SERVICE_URL/v1/users/doctor-probe/items" 2>/dev/null || true)"
  if [[ "$auth" == "200" ]]; then
    ok "vault authed read" "returned 200"
  else
    bad "vault authed read" "expected 200, got ${auth:-unreachable}"
  fi
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  bad "postgres" "DATABASE_URL is empty"
elif out="$(node -e '
  const pg = require("pg")
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 4000 })
  c.connect()
    .then(() => c.query("select to_regclass(\x27public.vault_item\x27) is not null as item, to_regclass(\x27public.vault_spend_log\x27) is not null as spend"))
    .then((r) => {
      const row = r.rows[0]
      if (!row.item || !row.spend) throw new Error("missing tables: vault_item=" + row.item + " vault_spend_log=" + row.spend)
      console.log("vault_item + vault_spend_log present")
      return c.end()
    })
    .catch((e) => { console.error(e.message); process.exit(1) })' 2>&1)"; then
  ok "postgres schema" "$out"
else
  bad "postgres schema" "${out##*$'\n'}"
fi

hv="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 3 "$VAULT_ADDR/v1/sys/health" 2>/dev/null || true)"
if [[ "$hv" == "200" ]]; then
  ok "hashicorp vault" "$VAULT_ADDR (health 200)"
else
  skip "hashicorp vault" "$VAULT_ADDR unreachable (status ${hv:-none}); Transit check will skip"
fi

if [[ "$failed" == "0" ]]; then
  echo "verify-vault doctor: ok"
else
  echo "verify-vault doctor: FAIL" >&2
fi
exit "$failed"
