# Desktop on microsandbox

Proves that a signed-in user gets a real guest: host-agent boots a microsandbox VM, the desktop row turns `running`, and the noVNC canvas on `/desktop` paints the guest's screen in real Chromium. The signed-out redirect in [desktop.md](./desktop.md) is not this proof.

## Who is allowed a desktop

Any signed-in user. A brand-new Free user can start one. There is no plan, entitlement, subscription or feature-flag gate on `POST /api/desktop/start` (`apps/web/server/routes/desktop/service.ts`, `startOrResumeDesktop`). The plan changes only these:

| Limit                                                                  | Free | Personal | Team |
| ---------------------------------------------------------------------- | ---- | -------- | ---- |
| `sandboxTimeoutSeconds` passed to create and resume                    | 1800 | 3600     | 3600 |
| `maxSnapshots`                                                         | 1    | 10       | 25   |
| `dailyMcpCallsLimit` (lifted to unlimited when `NODE_ENV=development`) | 1000 | none     | none |
| `sharedVncTakeover` in an organization                                 | no   | no       | yes  |

So a $KOMP payment does not unlock the desktop. It grants `personal` (the checkout hardcodes that plan) and with it the longer timeout and ten snapshots. Plans come only from the payment service (`GET /v1/entitlements`), cached 60 s in the web process.

What does stop a start:

- `DESKTOP_MAX_RUNNING` (default 7) rows already `running` or `starting`: 503 `DESKTOP_AT_CAPACITY`.
- `DESKTOP_MEMORY_HEADROOM_MIB` against `/proc/meminfo` of the web machine. `stack.sh` sets it to 0 on a split stack, because the guest runs on another machine.
- No `host` row `local`. The scheduler writes it when it sees host-agent's capacity fact. Without it the desktop insert fails on the `host_id` foreign key. `stack-doctor.sh` checks the row.
- A NATS `ensure-running` failure or a 120 s timeout: the row turns `error`, 502.

## Preconditions

- `msb doctor` passes on the agent machine and `msb image ls` lists `kompyutah-desktop:local` (`scripts/desktop-image.sh`).
- `stack.sh up` ran on each machine and `stack-doctor.sh` exits 0 on the app machine.

## Command

On the app machine (the one with the browser):

```bash
bash .cursor/skills/verify-kompyutah/scripts/drive.sh desktop-msb
```

Then, when `msb` is not on that machine, on the agent machine:

```bash
bash .cursor/skills/verify-kompyutah/scripts/msb-proof.sh <sandbox id the driver printed>
```

The driver signs up a fresh user through `/auth/sign-in` (email, mailed code from the app's own capture, verify), opens `/desktop`, clicks `start desktop`, and waits for the iframe titled `Kompyutah Cloud Desktop`. It then samples the noVNC canvas inside that same-origin iframe until `<html>` has `noVNC_connected` and the canvas shows at least 8 distinct colours, and reads the desktop row.

## Pass

All of these, from one run:

- `summary.json` has `liveFrame: true`, `rowRunning: true`, the `sandboxId`, and an empty `reloadsNeeded`.
- `desktop-row.json`: `status` is `running`, `sandbox_id` is `desk-<desktop id>`, `vnc_port` is in 20000–20999, and `vnc_host` is the agent machine's name for the stack.
- `3-live-frame.png` shows the guest: the Kompyutah top bar with a clock, Chrome, and the dock. A black or JSON frame is a fail.
- `msb-proof.sh` exits 0: `msb ls --running` lists the sandbox, and noVNC answers 200 on guest port 6080.

A warm boot (image already in the msb cache) took 11 s from the click to a painted frame.

## Gotchas

- The console sets the iframe `src` once. On the very first guest of a fresh stack, the first load got a 502 JSON body from the VNC proxy and stayed there, while `msb` already listed the sandbox. The next desktop painted without a reload. The driver records such a body and reloads (at most three times), and lists each reload in `reloadsNeeded`. Any entry there is a finding to report, not a pass.
- Each run creates a new user, so a new guest (1536 MiB). `stack.sh down` on the agent machine stops the guests `msb-proof.sh` recorded. It does not remove their disks.
- noVNC and the canvas are from the Debian `novnc` package in the guest image, not repo code.
- On a split stack the guest's noVNC port binds the agent machine's LAN address (`MICROSANDBOX_VNC_BIND`), so other machines on that LAN can open it while it runs. Run this on a trusted network.
