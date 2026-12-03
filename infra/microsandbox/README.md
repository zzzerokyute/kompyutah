# Microsandbox desktop

This image is the default desktop runtime. The [microsandbox](https://github.com/superradcompany/microsandbox) TypeScript SDK boots it when `DESKTOP_RUNTIME` is unset or `microsandbox`. Set `DESKTOP_RUNTIME=e2b` to use E2B instead. The default path does not need `E2B_API_URL` or `E2B_API_KEY`.

The Next.js server loads the `microsandbox` native module from `node_modules` (`serverExternalPackages` in `next.config.ts`). Do not bundle that addon.

The guest runs Xvfb on `DISPLAY=:99`, Google Chrome with CDP at `127.0.0.1:9222`, and noVNC on guest port `6080`. The host publishes `6080` on `127.0.0.1` at a port in `20000`–`20999` derived from the sandbox name. `/desktop` iframes `http://<MICROSANDBOX_VNC_HOST>:<port>/vnc.html`.

Each desktop asks for `MICROSANDBOX_DESKTOP_MEMORY_MIB` mebibytes, default `1536`. Plan about 2 GiB of host RAM per desktop once Chrome is open. The root disk is 8 GiB.

The guest matches the tools the MCP server runs inside the VM: `agent-browser --cdp http://127.0.0.1:9222`, `agent-desktop` on the AT-SPI bus, `xdotool`, `scrot`, ImageMagick, `xfce4-terminal`, `pcmanfm`, `git`, `python3`, and `jq`. `desktop_shell` rejects apt and the other system package managers, so mise is installed with `node@24`, `pnpm`, `bun`, `glow`, `uv`, and `ripgrep` under `/home/agent/.config/mise/config.toml`. Chrome is headed on `DISPLAY=:99` with CDP at `127.0.0.1:9222`. The microVM has no GPU, so Chrome is started with `--no-sandbox --disable-gpu --disable-dev-shm-usage`.

## Coolify

The app container is the process that starts the microVMs. The `msb` binary comes from the `microsandbox` npm package. Its state (image cache, VM disks, database) is `MSB_HOME`, which defaults to `~/.microsandbox`.

On the CachyOS host, `/dev/kvm` is already on the machine. The container does not see it unless Coolify adds the device. Use host networking so the noVNC ports published on `127.0.0.1:20000`–`20999` are the host's own ports. A browser on that machine can open them. Set `MICROSANDBOX_VNC_HOST` to a name that browser can resolve when it is not on the same machine, and set `MICROSANDBOX_VNC_BIND=0.0.0.0`. Production CSP allows `http://<MICROSANDBOX_VNC_HOST>:*` and `https://<MICROSANDBOX_VNC_HOST>:*`.

Coolify application settings:

| Setting | Value |
| --- | --- |
| Custom Docker Options | `--device /dev/kvm --network host` |
| Persistent volume | host path mounted at `/var/lib/microsandbox` |
| Memory limit | at least 4 GiB for the app plus one desktop; add about 2 GiB per extra desktop |

Environment (no `E2B_*` values):

```text
MSB_HOME=/var/lib/microsandbox
DESKTOP_RUNTIME=microsandbox
MICROSANDBOX_DESKTOP_IMAGE=kompyutah-desktop:local
MICROSANDBOX_DESKTOP_MEMORY_MIB=1536
MICROSANDBOX_DESKTOP_CPUS=2
MICROSANDBOX_VNC_HOST=127.0.0.1
MICROSANDBOX_VNC_BIND=127.0.0.1
```

`DESKTOP_RUNTIME` can be omitted. The default is already `microsandbox`.

First deploy, after the container is running and the volume is mounted. Docker tags are not visible to `msb` until this load. Run it on the host, writing into the same `MSB_HOME` the container uses:

```bash
docker build -t kompyutah-desktop:local infra/microsandbox/desktop
docker save kompyutah-desktop:local -o /var/lib/microsandbox/kompyutah-desktop.tar
docker exec -e MSB_HOME=/var/lib/microsandbox <app-container> \
  msb image load -i /var/lib/microsandbox/kompyutah-desktop.tar -t kompyutah-desktop:local
```

`msb` here is the binary from the app's `node_modules` (`pnpm exec msb` if it is not on `PATH`). Repeat the load only when the desktop image changes. The volume keeps the image cache and each desktop disk across redeploys. A new empty volume boots nothing until `msb image load` has been run once.

There is no registry push in this repo. A later deploy can replace the `docker save` step with `msb image pull <registry-ref>` into the same `MSB_HOME` when that image is published.

## Manual check

1. Confirm `/dev/kvm` is readable and writable by the app user.
2. Build `kompyutah-desktop:local`.
3. Load the tar with `msb image load -i /tmp/kompyutah-desktop.tar -t kompyutah-desktop:local`.
4. Run `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs scripts/verify-microsandbox-desktop.ts`. The app default is already microsandbox, so this check does not set `DESKTOP_RUNTIME` or any `E2B_*` variable.
5. Expect CDP `Browser` in the log, `typed` from `submit_code`'s script, the OTP field equal to `482913`, a PNG under `/tmp/kompyutah-msb-desktop.png`, and HTTP 200 from the printed noVNC URL.
6. Open `/desktop` while the dev server uses the same runtime. The frame should show the same X display. Take control still toggles `view_only` on that URL.
