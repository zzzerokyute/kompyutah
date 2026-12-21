# Desktop

The desktop console at `/desktop` is the live VNC and audit surface. Signed-out visitors are sent to sign-in. A guest frame needs a signed-in user and a runtime.

## Sub-features

- `desktop-gate` redirects a signed-out visit to sign-in.
- `desktop-console` shows the console after sign-in. Unproven without a session.
- `desktop-vnc` paints a guest frame. Unproven when `msb doctor` fails. [desktop-msb.md](./desktop-msb.md) signs up a user and proves both on the real stack.

## How to get to it (user POV)

- Choose `open your desktop` on the home page.
- Open `http://127.0.0.1:3000/desktop`.

## Driving it with the browser

Preconditions:

- `doctor.sh` exited 0.
- For `desktop-gate`, no session.
- For `desktop-console` and `desktop-vnc`, a signed-in user. This map does not seed one. If no account exists, record `verified-unreachable` and the missing session. Do not weaken the gate check to skip it.

- **Signed-out gate.** Open `http://127.0.0.1:3000/desktop`. The browser lands on `/auth/sign-in?redirectTo=%2Fdesktop`.
- **Proof.** Save the final URL and status to `.cursor/skills/verify-kompyutah/artifacts/desktop/gate.txt`.
- **Console and frame.** Only with a session. Open `/desktop` and confirm the console stays on `/desktop`. A VNC frame is proof only when the websocket connects. If `msb doctor` fails, record fake-or-unavailable and do not claim the guest.

## Gotchas

- The redirect is the signed-out feature. Treating it as a broken desktop hides the gate.
- The page stays on port 3000. When the realtime process is running, the audit stream and the VNC websocket use `NEXT_PUBLIC_REALTIME_URL`, which defaults to `http://localhost:3001`. The signed-out gate is still `GET /desktop` on port 3000.
- Snapshot checkpoints can show in the console. A guest frame still needs a session and a runtime. Guest export is unproven when the runtime does not return a file. Do not skip the signed-out redirect.
- `msb doctor` on Apple Silicon does not look for `/dev/kvm`. On Linux it does. Say which machine ran.
