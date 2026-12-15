---
name: verify-kompyutah
description: Drive the Kompyutah Next.js app the way a user does. Use to prove home, sign-in, docs, and the desktop gate, and to doctor a local instance before trusting it.
---

# Verify Kompyutah

The product is four processes: web, realtime, host-agent, and scheduler. Local HTTP checks use the web app at `http://127.0.0.1:3000`. A signed-out `/desktop` visit redirects to sign-in. That redirect is the proof for the gate. It is not proof that a desktop booted.

Postgres holds the desktop rows. NATS carries host RPC and facts. When `NATS_URL` contains a token or user and password, that is the NATS auth. Vault is optional and is read only when `VAULT_ADDR` is set. RustFS holds snapshot objects. `launch.sh` starts Postgres and the web process only. `mise run dev` starts the web app, a fake host-agent, one scheduler, and realtime. A guest proof needs host-agent with `HOST_AGENT_RUNTIME=microsandbox`.

Coolify nightly is the devel environment on the network named `kompyutah-nightly`. Coolify prod is the destination named `kompyutah-prod`, on a private network that does not publish VNC ports. Reach those hosts over the tailnet. Do not write hostnames, addresses, tokens, or secrets into this skill or its artifacts.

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
- Docs link: `read the docs` (href `/docs`)
- Docs heading: `connect an agent to your desktop.`
- Sign-in URL: `/auth/sign-in`
- Desktop URL: `/desktop` (redirects to `/auth/sign-in?redirectTo=%2Fdesktop` when signed out)

HTTP-only check, when a browser is not the thing under proof:

```bash
curl -sS -D - -o /tmp/kompyutah-home.html http://127.0.0.1:3000/
```

Pass for home is status 200 and the saved body contains `open your desktop`.

Feature recipes live in `features/`. Read `features/README.md` first.

Email OTP and magic link, including MCP OAuth after either one, are `features/email-otp.md`. The driver is `scripts/email-otp.mjs`. It needs `KOMPYUTAH_ORIGIN` and `MAIL_CAPTURE_TOKEN`.

## Evidence

Write proof under `.cursor/skills/verify-kompyutah/artifacts/<feature>/`. Keep the action and the resulting state: response status plus body excerpt, or a browser snapshot that shows the heading after the click. Do not treat a process start as proof.

Mocks are not used for home, sign-in, or docs. The desktop guest is unproven when `msb doctor` fails. Say so. Do not claim a VNC frame from the redirect alone.

Idle pause and a legacy sandbox are nightly recipes in `features/`. They need a test session and SSH over the tailnet. They check the desktop row and the microsandbox VM. The web redirect is not a substitute.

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
