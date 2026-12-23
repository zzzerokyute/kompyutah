# Desktop on microsandbox

Proves that a signed-in user gets a real guest: host-agent boots a microsandbox VM, the desktop row turns `running`, and the noVNC canvas on `/desktop` paints the guest's screen in real Chromium. The signed-out redirect in [desktop.md](./desktop.md) is not this proof.

## Who is allowed a desktop

Any signed-in user. A brand-new Free user can start one. There is no plan, entitlement, subscription or feature-flag gate on `POST /api/desktop/start` (`apps/web/server/routes/desktop/service.ts`, `startOrResumeDesktop`). The plan changes only these:

| Limit                                                                      | Free | Personal | Team |
| -------------------------------------------------------------------------- | ---- | -------- | ---- |
| `sandboxTimeoutSeconds`: session limit per boot, then the scheduler pauses | 1800 | 3600     | 3600 |
| `maxSnapshots`                                                             | 1    | 10       | 25   |
| `maxVaultItems`                                                            | 3    | 100      | 500  |
| `dailyMcpCallsLimit` (lifted to unlimited when `NODE_ENV=development`)     | 1000 | none     | none |
| `sharedVncTakeover` in an organization                                     | no   | no       | yes  |

So a $KOMP payment does not unlock the desktop. It grants `personal` (the checkout hardcodes that plan) and with it the longer session and ten snapshots. Plans come only from the payment service (`GET /v1/entitlements`), cached 60 s in the web process.

What does stop a start:

- `DESKTOP_MAX_RUNNING` (default 7) rows already `running` or `starting`: 503 `DESKTOP_AT_CAPACITY`.
- `DESKTOP_MEMORY_HEADROOM_MIB` against `/proc/meminfo` of the web machine. `stack.sh` sets it to 0 on a split stack, because the guest runs on another machine.
- No `host` row `local`. The scheduler writes it when it sees host-agent's capacity fact. Without it the desktop insert fails on the `host_id` foreign key. `stack-doctor.sh` checks the row.
- A NATS `ensure-running` failure or a 120 s timeout: the row turns `error`, 502.

## Session limit

`sandboxTimeoutSeconds` is enforced by the product, not by msb. On every boot (create, resume, restore) web writes `desktop.session_ends_at` = boot time + the plan's limit. Attaching to a guest that is already running keeps the deadline, so pressing start again does not extend it. Each scheduler tick (`DESKTOP_RECONCILE_MS`, default 60 s) pauses a `running` desktop past its deadline through host-agent's `ensure-paused`, the same stop idle pause uses, sets the row `paused` with `session_ends_at` empty, logs `DESKTOP_SESSION_LIMIT`, and writes a `desktop.session-limit` audit entry. The disk stays; resume starts a new session. So a desktop stops between the limit and the limit plus one tick.

msb 0.8.5 has `--max-duration` (SDK `maxDurationSeconds`), and it does stop a guest, also after `msb start`. It is not used: it is fixed when the sandbox is created and `modify()` cannot change it, so a Free desktop would keep 1800 s after the user pays, and nothing would mark the row.

To see it in minutes under `next dev`, set `DESKTOP_SESSION_LIMIT_S`. The driver sets the cookie `kompyutah-dev-session-limit`, which only `NODE_ENV=development` reads, which can only shorten the plan's limit, and which takes at least 30 s:

```bash
DESKTOP_SESSION_LIMIT_S=120 bash .cursor/skills/verify-kompyutah/scripts/drive.sh desktop-msb
```

It then waits for the row to leave `running` and writes `session-limit.json` (`sessionEndsAt`, `leftRunningAt`, `secondsAfterLimit`, the row) and `4-after-session-limit.png`. On the agent machine, `msb ls --running` stops listing the sandbox at the same tick.

## Display not reachable yet

The console sets the frame only once the display answers: it fetches the frame's noVNC page through the app's VNC proxy and waits for a 200 HTML page, retrying with backoff (0.5 s doubling to 4 s) behind a "connecting to the desktop display" status. After 60 s it shows "the desktop display is not answering" with a `retry display` button. A frame load that still comes back as anything but HTML sends it back to waiting, three times at most. A cross-origin stream (E2B) is set directly, as before.

`DESKTOP_DISPLAY_BLOCK_S=N` is the driver's test hook: for N seconds after the start click, the browser answers the frame's `vnc.html` with the proxy's own 502 body (`VNC_UPSTREAM_UNREACHABLE`). With N below 60 the frame must paint on its own, with `reloadsNeeded` empty. With N above 60 the driver records the error state, waits for the block to end, and clicks retry. Both land in `summary.json` under `displayBlock`.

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

- `summary.json` has `liveFrame: true`, `rowRunning: true`, the `sandboxId`, and an empty `reloadsNeeded`. The driver exits 1 when a reload was needed.
- `desktop-row.json`: `status` is `running`, `sandbox_id` is `desk-<desktop id>`, `vnc_port` is in 20000–20999, `vnc_host` is the agent machine's name for the stack, and `session_ends_at` is the boot time plus the plan's limit. The driver prints the `timestamp without time zone` columns (`updated_at`, `last_active_at`) as UTC: they hold UTC wall-clock time, and node-postgres would otherwise read them as the machine's local time (seven hours off in UTC+7).
- `3-live-frame.png` shows the guest: the Kompyutah top bar with a clock, Chrome, and the dock. A black or JSON frame is a fail.
- `msb-proof.sh` exits 0: `msb ls --running` lists the sandbox, and noVNC answers 200 on guest port 6080.

A warm boot (image already in the msb cache) took 11 s from the click to a painted frame.

## Gotchas

- Before the display wait, the console set the iframe `src` once. On the very first guest of a fresh stack, the first load got a 502 JSON body from the VNC proxy and stayed there until a reload. The driver still records such a body and reloads (at most three times), and lists each reload in `reloadsNeeded`. Any entry there is a failure.
- Each run creates a new user, so a new guest (1536 MiB). `stack.sh down` on the agent machine stops the guests `msb-proof.sh` recorded. It does not remove their disks.
- noVNC and the canvas are from the Debian `novnc` package in the guest image, not repo code.
- On a split stack the guest's noVNC port binds the agent machine's LAN address (`MICROSANDBOX_VNC_BIND`), so other machines on that LAN can open it while it runs. Run this on a trusted network.
