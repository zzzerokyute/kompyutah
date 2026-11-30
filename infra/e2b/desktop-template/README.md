# Kompyutah Desktop Template

Persistent Linux GUI desktop image (`kompyutah-desktop`) for Kompyutah microVMs.

## Included Stack
- **Display & WM**: `Xvfb` (`DISPLAY=:99`, `1440x900x24`) + `openbox`
- **Browser VNC**: `x11vnc` (`5900`) + `websockify` / `noVNC` served on port `6080` (`/vnc.html?autoconnect=true&resize=scale`)
- **Apps & Automation**: `chromium`, `xterm`, `xdotool`, `scrot`, `imagemagick`, `git`, `python3`, `jq`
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
