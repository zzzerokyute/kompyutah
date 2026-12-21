#!/usr/bin/env bash
# Restart the Robinhood Chain fork at the current head and relaunch the payment
# service on it, through the sibling skills. Run on the machine that runs both
# (the app machine on a split stack), right before a driver that lets the burner
# wallet make its own key: the public RPC is not an archive node, so a fresh
# address can be funded only for about 14 minutes after the fork starts.
#   bash fresh-fork.sh
# Needs KOMPPAY_DIR and PAYMENT_SERVICE_DIR. The web app does not need a restart:
# the RPC URL and the KompPay address stay the same.
set -euo pipefail

: "${KOMPPAY_DIR:?export KOMPPAY_DIR to the komppay checkout}"
: "${PAYMENT_SERVICE_DIR:?export PAYMENT_SERVICE_DIR to the payment service checkout}"
fork_skill="$KOMPPAY_DIR/.cursor/skills/verify-komppay"
kps_skill="$PAYMENT_SERVICE_DIR/.cursor/skills/verify-payment-service"

(cd "$KOMPPAY_DIR" && bash "$fork_skill/scripts/cleanup.sh")
(cd "$KOMPPAY_DIR" && FORK_BLOCK=latest bash "$fork_skill/scripts/fork.sh" >/dev/null)
(cd "$PAYMENT_SERVICE_DIR" && bash "$kps_skill/scripts/cleanup.sh" --service)
(cd "$PAYMENT_SERVICE_DIR" && bash "$kps_skill/scripts/launch.sh" >/dev/null)
(cd "$PAYMENT_SERVICE_DIR" && bash "$kps_skill/scripts/doctor.sh" >/dev/null) \
  || { echo "fresh-fork: payment service doctor failed" >&2; exit 1; }
grep -E '^(FORK_BLOCK|KOMPPAY_ADDRESS|KOMPPAY_START_BLOCK|FORK_STARTED_AT)=' "$fork_skill/run/fork.env"
echo "fresh-fork: fork and payment service are up. A fresh burner can be funded until about $(date -u -d "@$(($(sed -n 's/^FORK_STARTED_AT=//p' "$fork_skill/run/fork.env") + 840))" +%H:%M:%SZ 2>/dev/null || echo '14 minutes from now')."
