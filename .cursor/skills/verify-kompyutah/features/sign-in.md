# Sign-in

Sign-in is the Better Auth screen at `/auth/sign-in`. Existing accounts use X or email. New email sign-up is closed.

## Sub-features

- `sign-in-render` shows the sign-in screen.
- `sign-in-from-home` reaches that screen from `open your desktop`.

## How to get to it (user POV)

- Open `http://127.0.0.1:3000/auth/sign-in`.
- On the home page, choose `open your desktop`.

## Driving it with the browser

Preconditions:

- `doctor.sh` exited 0.
- No session cookie for `127.0.0.1`.

- **Open sign-in.** Go to `http://127.0.0.1:3000/auth/sign-in`. The page stays on `/auth/sign-in` and shows an email field.
- **Arrive from home.** Open `/`, then follow `open your desktop`. The address becomes `/auth/sign-in?redirectTo=%2Fdesktop`.
- **Proof.** Save a snapshot or the HTML to `.cursor/skills/verify-kompyutah/artifacts/sign-in/sign-in.html`. Status is 200. The body is the sign-in screen, not the marketing heading alone.

## Gotchas

- Do not submit the email form. This recipe proves the screen renders. It does not create a user.
- X OAuth leaves this origin. Stop at the button. Do not complete Twitter login.
- Email sign-up, password reset, and email verification are disabled. A link to those flows is a product bug, not a step to follow.
