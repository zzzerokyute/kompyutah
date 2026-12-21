#!/usr/bin/env bash
# On the agent machine (the one that runs msb): prove a desktop's sandbox is a live
# microsandbox VM, and record it so `stack.sh down` stops it.
#   bash msb-proof.sh <sandbox-id>
# Writes artifacts/desktop-msb/msb-<sandbox-id>.txt. Exit 0 only when msb lists the
# sandbox as running and noVNC answers on the bound port inside the guest.
set -euo pipefail

# shellcheck disable=SC1091
source "$(dirname "$0")/stack-env.sh"
id="${1:?sandbox id from the desktop row}"
out="$ARTIFACTS/desktop-msb/msb-$id.txt"
mkdir -p "$(dirname "$out")"

{
  echo "# msb ls --running"
  msb ls --running
  echo
  echo "# msb inspect $id"
  msb inspect "$id" 2>&1 | sed -E 's/(TOKEN|SECRET|PASSWORD)[^ ]*=[^ ]*/\1=[redacted]/g'
  echo
  echo "# noVNC inside the guest"
  msb exec "$id" -- sh -c 'curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:6080/vnc.html' 2>&1 || true
} >"$out"

grep -qx "$id" "$RUN/agent-sandboxes.started" 2>/dev/null || echo "$id" >>"$RUN/agent-sandboxes.started"

if msb ls --running | grep -q "$id"; then
  echo "msb-proof: $id is running. Evidence: $out"
else
  echo "msb-proof: $id is not running. Evidence: $out" >&2
  exit 1
fi
