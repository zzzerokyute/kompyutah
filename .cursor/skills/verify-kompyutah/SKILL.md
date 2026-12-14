---
name: verify-kompyutah
description: Drive the Kompyutah Next.js app the way a user does. Use to prove home, sign-in, docs, and the desktop gate, and to doctor a local instance before trusting it.
---

# Verify Kompyutah

Primary surface is the web app at `http://127.0.0.1:3000`. HTTP checks cover `GET /`. The desktop console, MCP, and a guest VM are separate journeys. A signed-out `/desktop` visit redirects to sign-in. That redirect is the proof for the gate. It is not proof that a desktop booted.

Two verification runs must not share one Next process. This skill records the pid it started and refuses to drive a different listener.

## Launch

From the repo root:

```bash
bash .cursor/skills/verify-kompyutah/scripts/launch.sh
```

The script starts `docker compose -p kompyutah up -d postgres` only when Postgres is not ready, runs `mise exec -- pnpm db:migrate`, then `mise exec -- pnpm dev`. The project name stays `kompyutah` from a worktree. The dev process keeps running after this script exits. Ready means `GET http://127.0.0.1:3000/` returns 200 and the body contains `kompyutah`. A database health check alone is not ready.

Logs and the pid are written to `.cursor/skills/verify-kompyutah/run/`. That directory is gitignored.

Teardown:

```bash
bash .cursor/skills/verify-kompyutah/scripts/cleanup.sh
```

Cleanup kills the pid in `run/dev.pid` and its children. It stops Postgres only when this launch started it (`run/compose.started`). It does not delete `.cursor/skills/verify-kompyutah/artifacts/`.

## Doctor

```bash
bash .cursor/skills/verify-kompyutah/scripts/doctor.sh
```

Doctor checks that `127.0.0.1:5432` accepts a connection and that Postgres is ready (`pg_isready` on the host, or `docker compose -p kompyutah exec postgres pg_isready` when the host has no client). It checks that `run/dev.pid` is alive when that file exists and that the listener on port 3000 is that pid or a descendant. It requires `GET /` to return 200 with `kompyutah` in the body. Exit 0 means the instance is worth driving. Any other exit means stop.

`VERIFY_SKIP_DB=1` is only for `doctor.test.mjs`, which has no Postgres. A live drive does not set it.

Unit check:

```bash
node --test .cursor/skills/verify-kompyutah/scripts/doctor.test.mjs
```

## Drive

Use the browser tools against `http://127.0.0.1:3000`. Prefer the accessible name over coordinates.

- Home heading: `kompyutah`
- Home link: `open your desktop` (href `/auth/sign-in?redirectTo=%2Fdesktop` when signed out)
- Docs link: `install mcp` (href `/docs`)
- Docs heading: `connect an agent to your desktop.`
- Sign-in URL: `/auth/sign-in`
- Desktop URL: `/desktop` (redirects to `/auth/sign-in?redirectTo=%2Fdesktop` when signed out)

HTTP-only check, when a browser is not the thing under proof:

```bash
curl -sS -D - -o /tmp/kompyutah-home.html http://127.0.0.1:3000/
```

Pass for home is status 200 and the saved body contains `open your desktop`.

Feature recipes live in `features/`. Read `features/README.md` first.

## Evidence

Write proof under `.cursor/skills/verify-kompyutah/artifacts/<feature>/`. Keep the action and the resulting state: response status plus body excerpt, or a browser snapshot that shows the heading after the click. Do not treat a process start as proof.

Mocks are not used for home, sign-in, or docs. The desktop guest is unproven when `msb doctor` fails. Say so. Do not claim a VNC frame from the redirect alone.

## Cleanup

Run `scripts/cleanup.sh` after the drive, including after a failed launch. Then confirm the artifact file still exists:

```bash
test -f .cursor/skills/verify-kompyutah/artifacts/home/home.html && echo evidence-kept
```

## Helpers

- `bash .cursor/skills/verify-kompyutah/scripts/launch.sh`
- `bash .cursor/skills/verify-kompyutah/scripts/doctor.sh`
- `bash .cursor/skills/verify-kompyutah/scripts/cleanup.sh`
- `node --test .cursor/skills/verify-kompyutah/scripts/doctor.test.mjs`
- Perf timing: `node scripts/perf/time-command.mjs --times 5 --label tsc -- mise exec -- pnpm exec tsc --noEmit --incremental false`
- In-process baseline: `node scripts/perf/in-process.mjs`

Perf numbers are local to the machine that recorded them. They are not a CI job. Record median, min, max, error count, and that the timed command exited 0.
