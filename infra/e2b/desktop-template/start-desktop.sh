#!/usr/bin/env bash
set -euo pipefail

export DISPLAY="${DISPLAY:-:99}"
if [ "$(id -u)" -eq 0 ]; then
  export HOME=/root
else
  export HOME="${HOME:-/home/agent}"
fi
# Older microsandbox desktops ran as root, so their state lives under /root.
# Copy it once into /home/agent. cp -n never overwrites newer agent files.
if [ "$(id -u)" -ne 0 ] && [ ! -f "$HOME/.migrated-from-root" ] && command -v sudo >/dev/null 2>&1 && sudo -n true 2>/dev/null; then
  sudo bash -c '
    set -e
    for sub in workspace notes .config/chromium .local/share/mise .config/mise .config/kompyutah; do
      if [ -d "/root/$sub" ] && [ -n "$(ls -A "/root/$sub" 2>/dev/null)" ]; then
        mkdir -p "/home/agent/$sub"
        cp -an "/root/$sub/." "/home/agent/$sub/" 2>/dev/null || true
      fi
    done
    chown -R agent:agent /home/agent
    touch /home/agent/.migrated-from-root
    chown agent:agent /home/agent/.migrated-from-root
  ' || true
fi

export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/tmp/runtime-agent}"
export ACCESSIBILITY_ENABLED=1
export GTK_MODULES=gail:atk-bridge
export QT_ACCESSIBILITY=1
export NO_AT_BRIDGE=0
export AGENT_BROWSER_NO_XVFB=1
export QT_QUICK_BACKEND=software
export QT_QPA_PLATFORM=xcb
export LIBGL_ALWAYS_SOFTWARE=1
export MISE_DATA_DIR="${MISE_DATA_DIR:-$HOME/.local/share/mise}"
export MISE_CONFIG_DIR="${MISE_CONFIG_DIR:-$HOME/.config/mise}"
export MISE_CACHE_DIR="${MISE_CACHE_DIR:-$HOME/.cache/mise}"
export MISE_YES=1
export NPM_CONFIG_PREFIX="${NPM_CONFIG_PREFIX:-$HOME/.local}"
export PATH="$MISE_DATA_DIR/shims:$HOME/.local/bin:/opt/kompyutah/bin:$PATH"

if [ "$(id -u)" -ne 0 ] && [ ! -w "$HOME" ] && command -v sudo >/dev/null 2>&1 && sudo -n true 2>/dev/null; then
  sudo chown agent:agent "$HOME" || true
fi

mkdir -p "$HOME/workspace" "$HOME/notes" "$HOME/.config/alacritty" "$HOME/.config/openbox" "$HOME/.config/chromium" "$MISE_CONFIG_DIR" "$MISE_DATA_DIR" "$HOME/.local/bin" "$HOME/.local/lib" "$MISE_CACHE_DIR" "$XDG_RUNTIME_DIR"
chmod 700 "$XDG_RUNTIME_DIR"

for dotfile in .bashrc .profile; do
  if [ ! -f "$HOME/$dotfile" ] && [ -f "/usr/share/kompyutah/skel/$dotfile" ]; then
    cp -n "/usr/share/kompyutah/skel/$dotfile" "$HOME/$dotfile" || true
  fi
done
if [ ! -f "$HOME/.config/openbox/rc.xml" ] && [ -f /usr/share/kompyutah/openbox/rc.xml ]; then
  cp -n /usr/share/kompyutah/openbox/rc.xml "$HOME/.config/openbox/rc.xml" || true
fi
if [ ! -f "$HOME/.config/openbox/menu.xml" ] && [ -f /usr/share/kompyutah/openbox/menu.xml ]; then
  cp -n /usr/share/kompyutah/openbox/menu.xml "$HOME/.config/openbox/menu.xml" || true
fi

if [ ! -f "$MISE_CONFIG_DIR/config.toml" ] && [ -f /usr/share/kompyutah/mise/config.toml ]; then
  cp /usr/share/kompyutah/mise/config.toml "$MISE_CONFIG_DIR/config.toml"
fi

ready_tries=30
at_spi_tries=30
if [ "${KOMPYUTAH_GUEST:-}" = "microsandbox" ]; then
  (mkdir -p /tmp/.X11-unix && chmod 1777 /tmp/.X11-unix) 2>/dev/null || sudo sh -c 'mkdir -p /tmp/.X11-unix && chmod 1777 /tmp/.X11-unix'
  ready_tries=100
  at_spi_tries=50
fi

# Clean stale X11, D-Bus, and Chromium locks after sandbox resume/restart
stale_locks=(
  /tmp/.X99-lock
  /tmp/.X11-unix/X99
  "$XDG_RUNTIME_DIR/bus"
  "$HOME/.config/chromium/SingletonLock"
  "$HOME/.config/chromium/SingletonCookie"
  "$HOME/.config/chromium/SingletonSocket"
  /tmp/kompyutah-session.env
)
rm -f "${stale_locks[@]}" 2>/dev/null || sudo rm -f "${stale_locks[@]}"

Xvfb "$DISPLAY" -screen 0 1440x900x24 -ac +extension GLX +extension COMPOSITE +extension DAMAGE +render -noreset >/tmp/xvfb.log 2>&1 &
XVFB_PID=$!

for _ in $(seq 1 "$ready_tries"); do
  if [ -S /tmp/.X11-unix/X99 ]; then
    break
  fi
  sleep 0.1
done

if [ "${KOMPYUTAH_GUEST:-}" = "microsandbox" ] && [ ! -S /tmp/.X11-unix/X99 ]; then
  echo "Xvfb did not create ${DISPLAY}" >&2
  cat /tmp/xvfb.log >&2 || true
  exit 1
fi

dbus-daemon --session --address="unix:path=$XDG_RUNTIME_DIR/bus" --nofork >/tmp/dbus.log 2>&1 &
DBUS_PID=$!

for _ in $(seq 1 "$ready_tries"); do
  if [ -S "$XDG_RUNTIME_DIR/bus" ]; then
    break
  fi
  sleep 0.1
done

if [ "${KOMPYUTAH_GUEST:-}" = "microsandbox" ] && [ ! -S "$XDG_RUNTIME_DIR/bus" ]; then
  echo "D-Bus session bus did not start" >&2
  cat /tmp/dbus.log >&2 || true
  exit 1
fi

export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"

if [ "${KOMPYUTAH_GUEST:-}" = "microsandbox" ]; then
  chmod 777 "$XDG_RUNTIME_DIR/bus" || true
fi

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
for _ in $(seq 1 "$at_spi_tries"); do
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
  printf 'export MISE_DATA_DIR=%q\n' "$MISE_DATA_DIR"
  printf 'export MISE_CONFIG_DIR=%q\n' "$MISE_CONFIG_DIR"
  printf 'export MISE_CACHE_DIR=%q\n' "$MISE_CACHE_DIR"
  printf 'export MISE_YES=%q\n' "$MISE_YES"
  printf 'export PATH=%q\n' "$PATH"
  if [ -n "${KOMPYUTAH_GUEST:-}" ]; then
    printf 'export KOMPYUTAH_GUEST=%q\n' "$KOMPYUTAH_GUEST"
  fi
} >/tmp/kompyutah-session.env.tmp
mv /tmp/kompyutah-session.env.tmp /tmp/kompyutah-session.env

openbox-session >/tmp/openbox.log 2>&1 &

for _ in $(seq 1 30); do
  if xprop -root _NET_SUPPORTING_WM_CHECK >/dev/null 2>&1; then
    break
  fi
  sleep 0.1
done

xcompmgr >/tmp/xcompmgr.log 2>&1 &
XCOMPMGR_PID=$!

/usr/local/bin/kompyutah-theme apply || true

sleep 0.2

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

trap 'kill "$QUICKSHELL_PID" "$XCOMPMGR_PID" "$XVFB_PID" "$DBUS_PID" 2>/dev/null || true' EXIT

exec websockify --web=/usr/share/novnc 6080 localhost:5900
