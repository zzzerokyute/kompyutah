# Kompyutah Desktop Template

Persistent Linux GUI desktop image (`kompyutah-desktop`) for Kompyutah microVMs.

## Included Stack
- **Base OS**: `ubuntu:24.04`
- **Display & WM**: `Xvfb` (`DISPLAY=:99`, `1440x900x24`) + `openbox`
- **Accessibility & Session Bus**: `dbus`, `at-spi2-core`, `libatk-bridge2.0-0t64`, persisted session env at `/tmp/kompyutah-session.env`
- **Browser VNC**: `x11vnc` (`5900`) + `websockify` / `noVNC` served on port `6080` (`/vnc.html?autoconnect=true&resize=scale`)
- **Persistent Browser**: Headed Chrome for Testing (`/usr/local/bin/kompyutah-chrome`) with CDP on `127.0.0.1:9222`, `--force-renderer-accessibility`, and profile stored at `/home/agent/.config/chromium`
- **Agent Automation CLIs**: `agent-browser` (CDP browser control) and `agent-desktop` (Linux AT-SPI desktop UI control), plus `xdotool`, `scrot`, `imagemagick`, `xterm`, `git`, `python3`, `jq`
- **Persistent Home**: `/home/agent/workspace` and `/home/agent/notes`

## Build & Register Template

Ensure your E2B Embed stack (`infra/e2b/`) is running and `.env` has `E2B_API_KEY` (and `E2B_API_URL` if pointing at local Embed):

```bash
./scripts/build-desktop-template.sh
```

Then set in `.env`:

```env
E2B_DESKTOP_TEMPLATE=kompyutah-desktop
```
