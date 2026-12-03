# Microsandbox desktop

This image is the default desktop runtime. The [microsandbox](https://github.com/superradcompany/microsandbox) TypeScript SDK boots it when `DESKTOP_RUNTIME` is unset or `microsandbox`. Set `DESKTOP_RUNTIME=e2b` to use E2B instead. The default path does not need `E2B_API_URL` or `E2B_API_KEY`.

The Next.js server loads the `microsandbox` native module from `node_modules` (`serverExternalPackages` in `next.config.ts`). Do not bundle that addon.

The guest runs Xvfb on `DISPLAY=:99`, Google Chrome with CDP at `127.0.0.1:9222`, and noVNC on guest port `6080`. The host publishes `6080` on `127.0.0.1` at a port in `20000`–`20999` derived from the sandbox name. `/desktop` iframes `http://<MICROSANDBOX_VNC_HOST>:<port>/vnc.html`.

Each desktop asks for `MICROSANDBOX_DESKTOP_MEMORY_MIB` mebibytes, default `1536`. Plan about 2 GiB of host RAM per desktop once Chrome is open. The root disk is 8 GiB.

## Coolify

The Next.js container is the process that spawns the microVMs. Give that container the KVM device and enough memory for the app plus every desktop:

```text
--device /dev/kvm
```

On the CachyOS host, `/dev/kvm` is already present. A container without that device cannot boot a libkrun VM. Leave `DESKTOP_RUNTIME` unset. Set `MICROSANDBOX_DESKTOP_IMAGE=kompyutah-desktop:local` and `MICROSANDBOX_VNC_HOST` to a host the browser can reach. No E2B variables are required. Production CSP allows `http://<MICROSANDBOX_VNC_HOST>:*` and `https://<MICROSANDBOX_VNC_HOST>:*` only when that variable is set. `127.0.0.1` is the machine running the app, which is correct when the browser is on that same machine.

Build the image, then load it into the microsandbox image store. Docker tags are not visible to `msb` until that load.

```bash
docker build -t kompyutah-desktop:local infra/microsandbox/desktop
docker save kompyutah-desktop:local -o /tmp/kompyutah-desktop.tar
msb image load -i /tmp/kompyutah-desktop.tar -t kompyutah-desktop:local
```

## Manual check

1. Confirm `/dev/kvm` is readable and writable by the app user.
2. Build `kompyutah-desktop:local`.
3. Load the tar with `msb image load -i /tmp/kompyutah-desktop.tar -t kompyutah-desktop:local`.
4. Run `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs scripts/verify-microsandbox-desktop.ts`. The app default is already microsandbox, so this check does not set `DESKTOP_RUNTIME` or any `E2B_*` variable.
5. Expect CDP `Browser` in the log, `typed` from `submit_code`'s script, the OTP field equal to `482913`, a PNG under `/tmp/kompyutah-msb-desktop.png`, and HTTP 200 from the printed noVNC URL.
6. Open `/desktop` while the dev server uses the same runtime. The frame should show the same X display. Take control still toggles `view_only` on that URL.
