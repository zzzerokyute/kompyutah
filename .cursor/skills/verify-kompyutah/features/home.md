# Home

Home is the marketing page. A signed-out visitor sees the product name and a link that starts sign-in on the way to the desktop.

## Sub-features

- `home-render` shows the `kompyutah` heading.
- `home-desktop-link` points `open your desktop` at sign-in when nobody is signed in.

## How to get to it (user POV)

- Open `http://127.0.0.1:3000/`.

## Driving it with the browser

Preconditions:

- `doctor.sh` exited 0.
- The browser has no Kompyutah session.

- **Open home.** Go to `http://127.0.0.1:3000/`. The heading reads `kompyutah` and the tagline reads `a persistent cloud desktop for your ai agent`.
- **Read the desktop link.** The link named `open your desktop` has href `/auth/sign-in?redirectTo=%2Fdesktop`.
- **Proof.** Save the response body to `.cursor/skills/verify-kompyutah/artifacts/home/home.html`. The file contains `kompyutah` and `open your desktop`. HTTP status is 200.

## Gotchas

- `GET /` returning 200 without the heading is not home. The HTML must contain the heading text.
- A signed-in session changes `open your desktop` so it points at `/desktop`. This recipe is the signed-out path.
