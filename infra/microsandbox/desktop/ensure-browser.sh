#!/usr/bin/env bash
set -euo pipefail

if [ -f /tmp/kompyutah-session.env ]; then
  # shellcheck disable=SC1091
  . /tmp/kompyutah-session.env
fi

export DISPLAY="${DISPLAY:-:99}"
export HOME="${HOME:-/home/agent}"

if curl -fsS --max-time 1 http://127.0.0.1:9222/json/version >/dev/null 2>&1; then
  exit 0
fi

mkdir -p "$HOME/.config/chromium"
rm -f \
  "$HOME/.config/chromium/SingletonLock" \
  "$HOME/.config/chromium/SingletonCookie" \
  "$HOME/.config/chromium/SingletonSocket"

nohup /usr/local/bin/kompyutah-chrome \
  --no-sandbox \
  --disable-dev-shm-usage \
  --disable-gpu \
  --no-first-run \
  --no-default-browser-check \
  --disable-background-networking \
  --disable-sync \
  --password-store=basic \
  --force-renderer-accessibility \
  --remote-debugging-address=127.0.0.1 \
  --remote-debugging-port=9222 \
  --user-data-dir="$HOME/.config/chromium" \
  --window-position=40,40 \
  --window-size=1280,800 \
  about:blank >/tmp/chromium.log 2>&1 </dev/null &

for _ in $(seq 1 100); do
  if curl -fsS --max-time 1 http://127.0.0.1:9222/json/version >/dev/null 2>&1; then
    exit 0
  fi
  sleep 0.2
done

echo "Chrome failed to expose CDP on 127.0.0.1:9222" >&2
tail -n 40 /tmp/chromium.log >&2 || true
exit 1
