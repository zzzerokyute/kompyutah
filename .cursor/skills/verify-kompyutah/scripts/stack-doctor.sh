#!/usr/bin/env bash
# Read-only: check every piece of the real stack this machine can see.
# One line per piece: ok, FAIL, or skip (with the reason). Exit 1 on any FAIL.
# A skip is not a pass. Billing and the fork are skipped only when their env is empty;
# set STACK_REQUIRE_BILLING=1 to make that a FAIL.
set -uo pipefail

# shellcheck disable=SC1091
source "$(dirname "$0")/stack-env.sh"
cd "$REPO"

failed=0
ok() { echo "ok    $1${2:+  $2}"; }
bad() { echo "FAIL  $1  $2"; failed=1; }
skip() { echo "skip  $1  $2"; }

body="$(mktemp)"
trap 'rm -f "$body"' EXIT

get() { curl -sS -o "$body" -w '%{http_code}' --max-time "${2:-5}" "$1" 2>/dev/null || true; }

rpc() {
  curl -sS --max-time 5 -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"$2\",\"params\":$3}" "$1" 2>/dev/null \
    | sed -n 's/.*"result":"\([^"]*\)".*/\1/p'
}

# Postgres: a real query through the repo's pg driver, from this machine.
if out="$("${NODE_RUN[@]}" node -e '
  const pg = require("pg")
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 4000 })
  c.connect().then(() => c.query("select (to_regclass(\x27public.desktop\x27) is not null and to_regclass(\x27public.vault_item\x27) is not null) as migrated"))
    .then((r) => { console.log(r.rows[0].migrated ? "migrated" : "reachable, not migrated yet (stack.sh up on the app machine migrates)"); return c.end() })
    .catch((e) => { console.error(e.message); process.exit(1) })' 2>&1)"; then
  ok postgres "$out"
else
  bad postgres "${out##*$'\n'}"
fi

code="$(get "$STACK_NATS_MONITOR/healthz")"
[[ "$code" == "200" ]] && ok nats || bad nats "GET $STACK_NATS_MONITOR/healthz returned ${code:-nothing}"

code="$(get "$STACK_HOST_AGENT_HEALTH")"
if [[ "$code" == "200" ]]; then
  ok host-agent
else
  bad host-agent "GET $STACK_HOST_AGENT_HEALTH returned ${code:-nothing}"
fi

if has_part agent; then
  if msb doctor >/dev/null 2>&1; then ok "msb doctor"; else bad "msb doctor" "failed on $(uname -s)"; fi
  if msb image ls 2>/dev/null | grep -q "${MICROSANDBOX_DESKTOP_IMAGE%%:*}"; then
    ok "msb image" "$MICROSANDBOX_DESKTOP_IMAGE"
  else
    bad "msb image" "$MICROSANDBOX_DESKTOP_IMAGE not loaded (scripts/desktop-image.sh)"
  fi
else
  skip "msb doctor" "msb runs on the agent machine; host-agent health above is the check from here"
fi

if has_part app; then
  code="$(get "$STACK_VAULT_HEALTH")"
  [[ "$code" == "200" ]] && ok vault "$VAULT_SERVICE_URL" || bad vault "GET $STACK_VAULT_HEALTH returned ${code:-nothing}"
  code="$(get "$STACK_SCHEDULER_HEALTH")"
  [[ "$code" == "200" ]] && ok scheduler || bad scheduler "GET $STACK_SCHEDULER_HEALTH returned ${code:-nothing}"
  code="$(get "${NEXT_PUBLIC_REALTIME_URL%/}/healthz")"
  [[ "$code" == "200" ]] && ok realtime || bad realtime "GET ${NEXT_PUBLIC_REALTIME_URL%/}/healthz returned ${code:-nothing}"
  code="$(get "$KOMPYUTAH_ORIGIN/" 20)"
  if [[ "$code" == "200" ]] && grep -q kompyutah "$body"; then
    ok web "$KOMPYUTAH_ORIGIN"
  else
    bad web "GET $KOMPYUTAH_ORIGIN/ returned ${code:-nothing}"
  fi
  # The host row exists only after the scheduler saw a host-agent capacity fact.
  # Without it a desktop insert fails on the host_id foreign key.
  if out="$("${NODE_RUN[@]}" node -e '
    const pg = require("pg")
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 4000 })
    c.connect().then(() => c.query("select id, vnc_host, extract(epoch from now() - last_seen_at)::int as age from host"))
      .then((r) => { const h = r.rows.find((x) => x.id === "local"); if (!h) throw new Error("no host row local"); if (h.age > 30) throw new Error("host local last seen " + h.age + "s ago"); console.log("local vnc_host " + h.vnc_host + " seen " + h.age + "s ago"); return c.end() })
      .catch((e) => { console.error(e.message); process.exit(1) })' 2>&1)"; then
    ok "host row" "$out"
  else
    bad "host row" "${out##*$'\n'}"
  fi
fi

if [[ -n "$PAYMENT_SERVICE_URL" ]]; then
  code="$(get "${PAYMENT_SERVICE_URL%/}/healthz")"
  [[ "$code" == "200" ]] && ok "payment service" || bad "payment service" "GET ${PAYMENT_SERVICE_URL%/}/healthz returned ${code:-nothing}"
  [[ -n "$PAYMENT_SERVICE_TOKEN" ]] || bad "payment service" "PAYMENT_SERVICE_TOKEN is empty, so the web app treats billing as off"
elif [[ "${STACK_REQUIRE_BILLING:-}" == "1" ]]; then
  bad "payment service" "PAYMENT_SERVICE_URL is empty"
else
  skip "payment service" "PAYMENT_SERVICE_URL is empty, billing is off (everyone is Free)"
fi

if [[ -n "$NEXT_PUBLIC_ROBINHOOD_RPC_URL" ]]; then
  chain="$(rpc "$NEXT_PUBLIC_ROBINHOOD_RPC_URL" eth_chainId '[]')"
  if [[ "$chain" == "0x1237" ]]; then ok fork "chain 4663 at $NEXT_PUBLIC_ROBINHOOD_RPC_URL"; else bad fork "eth_chainId is ${chain:-unreachable}, want 0x1237 (4663)"; fi
  if [[ -n "$KOMPPAY_ADDRESS" ]]; then
    code_hex="$(rpc "$NEXT_PUBLIC_ROBINHOOD_RPC_URL" eth_getCode "[\"$KOMPPAY_ADDRESS\",\"latest\"]")"
    if [[ ${#code_hex} -gt 2 ]]; then ok KompPay "code at $KOMPPAY_ADDRESS"; else bad KompPay "no code at $KOMPPAY_ADDRESS"; fi
  else
    bad KompPay "KOMPPAY_ADDRESS is empty (set it, or KOMPPAY_DIR with run/fork.env)"
  fi
  token_code="$(rpc "$NEXT_PUBLIC_ROBINHOOD_RPC_URL" eth_getCode "[\"$KOMP_TOKEN\",\"latest\"]")"
  if [[ ${#token_code} -gt 2 ]]; then ok '$KOMP' "code at $KOMP_TOKEN"; else bad '$KOMP' "no code at $KOMP_TOKEN"; fi
elif [[ "${STACK_REQUIRE_BILLING:-}" == "1" ]]; then
  bad fork "NEXT_PUBLIC_ROBINHOOD_RPC_URL is empty (set it, or KOMPPAY_DIR with run/fork.env)"
else
  skip fork "NEXT_PUBLIC_ROBINHOOD_RPC_URL is empty"
fi

if [[ "$failed" == "0" ]]; then
  echo "stack-doctor: ok (parts: $STACK_PARTS)"
else
  echo "stack-doctor: FAIL (parts: $STACK_PARTS)" >&2
fi
exit "$failed"
