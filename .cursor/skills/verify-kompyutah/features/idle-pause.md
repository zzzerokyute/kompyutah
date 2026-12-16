# Idle pause

The scheduler asks host-agent to stop an idle guest. The desktop row becomes `paused` only after that reply. The sandbox record and its disk stay. Guest memory does not. Open tabs and processes are gone on resume. That is expected.

## Preconditions

- SSH to the nightly host over the tailnet. Do not write the hostname here.
- A signed-in test user with one desktop.
- Scheduler and host-agent are the devel build. `HOST_AGENT_RUNTIME=microsandbox`.
- Note the current `DESKTOP_IDLE_MS` before changing it.

## Drive

1. Start the desktop from the signed-in console.
2. Read `desktop.sandbox_id`, `desktop.vnc_port`, and `desktop.status` for that user. Status is `running`.
3. In the guest, write a marker file, for example `echo survived > "$HOME/idle-marker"`, through the desktop shell.
4. On the scheduler service set `DESKTOP_IDLE_MS=1000` and restart only the scheduler.
5. Leave the desktop alone for longer than that window.
6. Read the row again. `status` is `paused` and `vnc_url` is empty. `sandbox_id` and `vnc_port` are unchanged.
7. On the host-agent machine, list the sandbox with that `sandbox_id`. Its status is stopped (or paused). The sandbox is still listed. It was not removed.
8. Open the desktop again so the app resumes it. The row is `running` on the same `sandbox_id` and the same `vnc_port`.
9. Read the marker file. The text is still `survived`.
10. Set `DESKTOP_IDLE_MS` back to `1200000` and restart the scheduler.

## Failures

- The row is `paused` while the sandbox is still `running`. That is the bug this recipe exists to catch.
- The sandbox name changed, or a new empty sandbox replaced a disk that was still present. A missing catalog entry with no disk logs `DESKTOP_FRESH_DISK`.
- Do not call a stop that deletes the sandbox. Idle pause only stops it.

## Proof

Write the before and after row fields and the sandbox status to `.cursor/skills/verify-kompyutah/artifacts/idle-pause/result.txt`. Omit hostnames, addresses, and secrets.
