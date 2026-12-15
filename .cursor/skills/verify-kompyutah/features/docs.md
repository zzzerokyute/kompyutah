# Docs

Docs tells a person how to connect an MCP client. The page is public.

## Sub-features

- `docs-render` shows the connect heading.
- `docs-back` returns home.

## How to get to it (user POV)

- Open `http://127.0.0.1:3000/docs`.
- On the home page, choose `read the docs`.

## Driving it with the browser

Preconditions:

- `doctor.sh` exited 0.

- **Open docs.** Go to `http://127.0.0.1:3000/docs`. The heading reads `connect an agent to your desktop.`
- **Return home.** Follow `back to kompyutah`. The address is `/` and the home heading is visible.
- **Proof.** Save the docs HTML to `.cursor/skills/verify-kompyutah/artifacts/docs/docs.html`. Status is 200 and the heading text is in the file.

## Gotchas

- Do not click a client install that leaves the site. The heading is the proof.
