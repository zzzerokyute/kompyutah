#!/usr/bin/env bash
set -euo pipefail

export DISPLAY="${DISPLAY:-:99}"
export HOME="${HOME:-/home/agent}"
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/tmp/runtime-agent}"
export ACCESSIBILITY_ENABLED=1
export GTK_MODULES=gail:atk-bridge
export QT_ACCESSIBILITY=1
export NO_AT_BRIDGE=0
export AGENT_BROWSER_NO_XVFB=1
export QT_QUICK_BACKEND=software
export QT_QPA_PLATFORM=xcb
export LIBGL_ALWAYS_SOFTWARE=1

mkdir -p "$HOME/workspace" "$HOME/notes" "$HOME/.config/chromium" "$XDG_RUNTIME_DIR"
chmod 700 "$XDG_RUNTIME_DIR"

# Clean stale X11, D-Bus, and Chromium locks after sandbox resume/restart
rm -f \
  /tmp/.X99-lock \
  /tmp/.X11-unix/X99 \
  "$XDG_RUNTIME_DIR/bus" \
  "$HOME/.config/chromium/SingletonLock" \
  "$HOME/.config/chromium/SingletonCookie" \
  "$HOME/.config/chromium/SingletonSocket"

Xvfb "$DISPLAY" -screen 0 1440x900x24 -ac +extension GLX +render -noreset >/tmp/xvfb.log 2>&1 &
XVFB_PID=$!

for _ in $(seq 1 30); do
  if [ -S /tmp/.X11-unix/X99 ]; then
    break
  fi
  sleep 0.1
done

dbus-daemon --session --address="unix:path=$XDG_RUNTIME_DIR/bus" --nofork >/tmp/dbus.log 2>&1 &
DBUS_PID=$!

for _ in $(seq 1 30); do
  if [ -S "$XDG_RUNTIME_DIR/bus" ]; then
    break
  fi
  sleep 0.1
done

export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"

gsettings set org.gnome.desktop.interface toolkit-accessibility true 2>/dev/null || true

AT_SPI_LAUNCHER=""
if [ -x /usr/libexec/at-spi-bus-launcher ]; then
  AT_SPI_LAUNCHER="/usr/libexec/at-spi-bus-launcher"
elif [ -x /usr/lib/at-spi2-core/at-spi-bus-launcher ]; then
  AT_SPI_LAUNCHER="/usr/lib/at-spi2-core/at-spi-bus-launcher"
fi

if [ -n "$AT_SPI_LAUNCHER" ]; then
  "$AT_SPI_LAUNCHER" --launch-immediately >/tmp/at-spi.log 2>&1 &
fi

AT_SPI_BUS_ADDRESS=""
for _ in $(seq 1 30); do
  addr="$(dbus-send --session --print-reply=literal --dest=org.a11y.Bus /org/a11y/bus org.a11y.Bus.GetAddress 2>/dev/null | tr -d '[:space:]' || true)"
  if [ -n "$addr" ]; then
    AT_SPI_BUS_ADDRESS="$addr"
    export AT_SPI_BUS_ADDRESS
    break
  fi
  sleep 0.1
done

{
  printf 'export DISPLAY=%q\n' "$DISPLAY"
  printf 'export HOME=%q\n' "$HOME"
  printf 'export XDG_RUNTIME_DIR=%q\n' "$XDG_RUNTIME_DIR"
  printf 'export DBUS_SESSION_BUS_ADDRESS=%q\n' "$DBUS_SESSION_BUS_ADDRESS"
  if [ -n "$AT_SPI_BUS_ADDRESS" ]; then
    printf 'export AT_SPI_BUS_ADDRESS=%q\n' "$AT_SPI_BUS_ADDRESS"
  fi
  printf 'export ACCESSIBILITY_ENABLED=%q\n' "$ACCESSIBILITY_ENABLED"
  printf 'export GTK_MODULES=%q\n' "$GTK_MODULES"
  printf 'export QT_ACCESSIBILITY=%q\n' "$QT_ACCESSIBILITY"
  printf 'export NO_AT_BRIDGE=%q\n' "$NO_AT_BRIDGE"
  printf 'export AGENT_BROWSER_NO_XVFB=%q\n' "$AGENT_BROWSER_NO_XVFB"
  printf 'export QT_QUICK_BACKEND=%q\n' "$QT_QUICK_BACKEND"
  printf 'export QT_QPA_PLATFORM=%q\n' "$QT_QPA_PLATFORM"
  printf 'export LIBGL_ALWAYS_SOFTWARE=%q\n' "$LIBGL_ALWAYS_SOFTWARE"
} >/tmp/kompyutah-session.env.tmp
mv /tmp/kompyutah-session.env.tmp /tmp/kompyutah-session.env

openbox-session >/tmp/openbox.log 2>&1 &

for _ in $(seq 1 30); do
  if xprop -root _NET_SUPPORTING_WM_CHECK >/dev/null 2>&1; then
    break
  fi
  sleep 0.1
done

/usr/local/bin/kompyutah-theme apply || true

quickshell -p /etc/kompyutah/quickshell >/tmp/quickshell.log 2>&1 &
QUICKSHELL_PID=$!

/usr/local/bin/kompyutah-ensure-browser || true

x11vnc \
  -display "$DISPLAY" \
  -forever \
  -shared \
  -nopw \
  -rfbport 5900 \
  -xkb \
  -bg \
  -o /tmp/x11vnc.log

trap 'kill "$QUICKSHELL_PID" "$XVFB_PID" "$DBUS_PID" 2>/dev/null || true' EXIT

exec websockify --web=/usr/share/novnc 6080 localhost:5900
