# Desktop

The desktop console at `/desktop` is the live VNC and audit surface. Signed-out visitors are sent to sign-in. A guest frame needs a signed-in user and a runtime.

## Sub-features

- `desktop-gate` redirects a signed-out visit to sign-in.
- `desktop-console` shows the console after sign-in. Unproven without a session.
- `desktop-vnc` paints a guest frame. Unproven when `msb doctor` fails.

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
- `msb doctor` on Apple Silicon does not look for `/dev/kvm`. On Linux it does. Say which machine ran.
