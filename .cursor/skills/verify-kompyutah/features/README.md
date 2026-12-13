# Kompyutah verification map

This directory is the maintained source for verifying user-facing Kompyutah behavior. Read this index, then drive the matching feature file.

## Baseline preconditions

- App URL is `http://127.0.0.1:3000`.
- Postgres is `postgres://kompyutah:kompyutah@localhost:5432/kompyutah`.
- Launch with `bash .cursor/skills/verify-kompyutah/scripts/launch.sh`.
- Run `bash .cursor/skills/verify-kompyutah/scripts/doctor.sh` and require exit 0 before the first drive.
- Drive only the Next process recorded in `.cursor/skills/verify-kompyutah/run/dev.pid`.

## Driving conventions

- Start from a signed-out browser unless the feature names a session.
- Prefer link names `open your desktop`, `install mcp`, and `back to kompyutah`.
- A redirect to `/auth/sign-in` is a result to record, not a failure to hide.
- Keep proof files under `.cursor/skills/verify-kompyutah/artifacts/`. Cleanup must not delete them.

## Features

- [Home](./home.md) covers the marketing page and the signed-out desktop link.
- [Sign-in](./sign-in.md) covers `/auth/sign-in` rendering.
- [Desktop](./desktop.md) covers the signed-out gate. A guest and VNC frame need a session and a runtime.
- [Docs](./docs.md) covers `/docs` and the MCP install heading.
