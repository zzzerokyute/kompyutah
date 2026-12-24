#!/usr/bin/env bash
set -euo pipefail

SKILL="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO="$(cd "$SKILL/../../.." && pwd)"
STAMP="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
OUT="$SKILL/artifacts/formal/$STAMP"
mkdir -p "$OUT"
cd "$REPO"

status=0
node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs \
  --test packages/vault/src/formal-verify.test.ts | tee "$OUT/stdout.log" || status=$?

node -e '
const fs = require("node:fs")
const lines = fs.readFileSync(process.argv[1], "utf8").split("\n")
const models = []
for (const line of lines) {
  const t = line.trim().replace(/^# /, "")
  if (t.startsWith("{\"model\":")) {
    try { models.push(JSON.parse(t)) } catch {}
  }
}
const summary = {
  verdict: process.argv[3] === "0" ? "PASS" : "FAIL",
  exitCode: Number(process.argv[3]),
  models,
}
fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n")
' "$OUT/stdout.log" "$OUT/summary.json" "$status"

echo "formal-verify artifact: $OUT/summary.json"
exit "$status"
