#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TEMPLATE_DIR="$ROOT_DIR/infra/e2b/desktop-template"

if [ -f "$ROOT_DIR/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT_DIR/.env"
  set +a
fi

if [ -z "${E2B_API_KEY:-}" ]; then
  echo "error: E2B_API_KEY is required to build the E2B desktop template." >&2
  exit 1
fi

echo "Building E2B template from $TEMPLATE_DIR..."
cd "$TEMPLATE_DIR"
exec pnpm dlx @e2b/cli@2 template create "${E2B_DESKTOP_TEMPLATE:-kompyutah-desktop}" \
  --dockerfile e2b.Dockerfile \
  --cmd /usr/local/bin/start-desktop.sh \
  --ready-cmd "curl -sf http://127.0.0.1:6080/vnc.html >/dev/null" \
  --cpu-count "${E2B_DESKTOP_CPU_COUNT:-2}" \
  --memory-mb "${E2B_DESKTOP_MEMORY_MB:-2048}"
