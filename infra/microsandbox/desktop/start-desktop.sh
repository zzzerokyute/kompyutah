#!/usr/bin/env bash
set -euo pipefail

export DISPLAY="${DISPLAY:-:99}"
export HOME="${HOME:-/root}"

mkdir -p "$HOME/.config/chromium" /tmp/.X11-unix
chmod 1777 /tmp/.X11-unix

rm -f /tmp/.X99-lock /tmp/.X11-unix/X99

Xvfb "$DISPLAY" -screen 0 1440x900x24 -ac +extension GLX +render -noreset >/tmp/xvfb.log 2>&1 &

for _ in $(seq 1 100); do
  if [ -S /tmp/.X11-unix/X99 ]; then
    break
  fi
  sleep 0.1
done

if [ ! -S /tmp/.X11-unix/X99 ]; then
  echo "Xvfb did not create ${DISPLAY}" >&2
  cat /tmp/xvfb.log >&2 || true
  exit 1
fi

openbox >/tmp/openbox.log 2>&1 &

x11vnc \
  -display "$DISPLAY" \
  -forever \
  -shared \
  -nopw \
  -rfbport 5900 \
  -bg \
  -o /tmp/x11vnc.log

{
  printf 'export DISPLAY=%q\n' "$DISPLAY"
  printf 'export HOME=%q\n' "$HOME"
} >/tmp/kompyutah-session.env

exec websockify --web=/usr/share/novnc 6080 localhost:5900
