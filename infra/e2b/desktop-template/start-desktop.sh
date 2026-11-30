#!/usr/bin/env bash
set -euo pipefail

export DISPLAY="${DISPLAY:-:99}"
export HOME="${HOME:-/home/agent}"

mkdir -p "$HOME/workspace" "$HOME/notes"

# Clean stale X11 locks after sandbox resume/restart
rm -f /tmp/.X99-lock /tmp/.X11-unix/X99

Xvfb "$DISPLAY" -screen 0 1440x900x24 -ac +extension GLX +render -noreset >/tmp/xvfb.log 2>&1 &
XVFB_PID=$!

for _ in $(seq 1 30); do
  if [ -S /tmp/.X11-unix/X99 ]; then
    break
  fi
  sleep 0.1
done

openbox-session >/tmp/openbox.log 2>&1 &

x11vnc \
  -display "$DISPLAY" \
  -forever \
  -shared \
  -nopw \
  -rfbport 5900 \
  -xkb \
  -bg \
  -o /tmp/x11vnc.log

trap 'kill "$XVFB_PID" 2>/dev/null || true' EXIT

exec websockify --web=/usr/share/novnc 6080 localhost:5900
