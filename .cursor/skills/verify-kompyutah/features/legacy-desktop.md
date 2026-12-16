# Legacy desktop

Sandboxes created before the `desk-<desktopId>` name were named `desk-<userId>` and published VNC on `127.0.0.1` at `microsandboxVncPort(name)` (`20000 + (hash % 1000)`). The desktop row stores that name in `sandbox_id`. Resume must start that sandbox, not create `desk-<desktopId>`.

## Preconditions

- SSH to the nightly host over the tailnet. Do not write the hostname here.
- A test user id. host-agent is `HOST_AGENT_RUNTIME=microsandbox`.
- `MICROSANDBOX_VNC_BIND` for new sandboxes may be `0.0.0.0`. This seed still publishes on `127.0.0.1`.

## Seed

Create the sandbox the way `c35a474` did, in `server/lib/desktop-runtime/microsandbox.ts` `create`:

- Name: `desk-` plus the lowercased user id, with characters outside `[a-z0-9-]` replaced by `-`.
- Port: `microsandboxVncPort(name)`.
- Bind: `127.0.0.1`, guest port `6080`.
- `Sandbox.builder(name).image(image).cpus(cpus).memory(memoryMib).rootDisk(8192).portBind("127.0.0.1", port, 6080).detached(true).pullPolicy("if-missing").connectOrCreate()`.

Write `echo survived > "$HOME/legacy-marker"` in that guest, then stop the sandbox without removing it. Set `desktop.sandbox_id` to that name and `desktop.vnc_port` to that port. Leave `status` as `paused` or `stopped` so the next open resumes it.

## Drive

1. Sign in as that user and open the desktop.
2. The running sandbox name is the seeded `desk-<userId>` name. No second sandbox named `desk-<desktopId>` exists.
3. The marker file still contains `survived`.
4. If the catalog entry and the sandbox directory are both gone, start logs `DESKTOP_FRESH_DISK` with reason `no-data` and creates a sandbox with the stored name. If the directory still has `upper.ext4` or `rootfs.raw`, start logs `DESKTOP_DISK_REATTACHED` and boots that disk.

## Proof

Write the sandbox name, the port, and the marker text to `.cursor/skills/verify-kompyutah/artifacts/legacy-desktop/result.txt`. Omit hostnames, addresses other than the loopback bind, and secrets.
