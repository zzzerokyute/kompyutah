#!/usr/bin/env bash
# Build the microsandbox desktop image with Docker and load it into msb.
# Run once per machine that runs host-agent, and again when infra/e2b/desktop-template changes.
# A cold build took about 6 minutes on an M-series Mac. The load is about a minute.
set -euo pipefail

SKILL="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$SKILL/../../.." && pwd)"
RUN="$SKILL/run"
IMAGE="${MICROSANDBOX_DESKTOP_IMAGE:-kompyutah-desktop:local}"
mkdir -p "$RUN"

if [[ "${1:-}" != "--force" ]] && msb image ls 2>/dev/null | grep -q "${IMAGE%%:*}"; then
  echo "desktop-image: msb already has $IMAGE (pass --force to rebuild)"
  exit 0
fi

docker build \
  -f "$REPO/infra/e2b/desktop-template/e2b.Dockerfile" \
  --target microsandbox \
  -t "$IMAGE" \
  "$REPO/infra/e2b/desktop-template"
tar_path="$RUN/desktop-image.tar"
docker save "$IMAGE" -o "$tar_path"
msb image load -i "$tar_path" -t "$IMAGE"
rm -f "$tar_path"
msb image ls
echo "desktop-image: loaded $IMAGE"
