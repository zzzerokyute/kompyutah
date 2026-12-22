---
name: verify-kompyutah
description: Drive the Kompyutah Next.js app the way a user does. Use to prove home, sign-in, docs, the desktop gate, a real microsandbox desktop, paying with $KOMP through the RainbowKit wallet dialog and its burner wallet, the card rail, and the paid limits, and to stand up and doctor the full local stack (Docker infra, host-agent on msb, scheduler, realtime, web, payment service, Robinhood Chain fork) before trusting it.
---

# Verify Kompyutah

The product is five processes: web, realtime, host-agent, scheduler, and vault. Local HTTP checks use the web app at `http://127.0.0.1:3000`. A signed-out `/desktop` visit redirects to sign-in. That redirect is the proof for the gate. It is not proof that a desktop booted.

Postgres holds the desktop rows. NATS carries host RPC and facts. When `NATS_URL` contains a token or user and password, that is the NATS auth. Vault is optional and is read only when `VAULT_ADDR` is set. RustFS holds snapshot objects. `launch.sh` starts Postgres and the web process only. `mise run dev` starts the web app, a fake host-agent, one scheduler, and realtime. A guest proof needs host-agent with `HOST_AGENT_RUNTIME=microsandbox`. `scripts/stack.sh` starts all of it for real, across two machines when Docker and `msb` live on one and the browser on another. See Real stack.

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

## Real stack

`scripts/stack.sh up|down|status` starts the parts named in `STACK_PARTS` on the machine it runs on, and records every pid, compose service and guest it started under `run/`:

- `infra`: `postgres`, `nats`, `vault`, `rustfs` from `compose.yaml` (project `kompyutah`), only those not already running. If Docker publishes them on loopback only, a `tcp-forward.mjs` process forwards ports 5432, 4222 and 8222 from the LAN address so the app machine can reach them. Writes `run/infra.env` with that address.
- `agent`: `msb doctor`, then host-agent with `HOST_AGENT_RUNTIME=microsandbox` (health on 3010). The guest image must already be loaded: `scripts/desktop-image.sh` builds it with Docker and runs `msb image load` (about 6 minutes cold, once per machine).
- `app`: `pnpm db:migrate`, vault (health 3012), scheduler (health 3011), realtime (3001), and `pnpm dev` (3000).

A machine with `docker` and `msb` defaults to `infra agent`, any other to `app`. One machine with all of them sets `STACK_PARTS="infra agent app"`. `stack-env.sh` holds the env every process gets. It generates `BETTER_AUTH_SECRET` and `MAIL_CAPTURE_TOKEN` into `run/secrets.env` once and never prints them.

The browser origin is `http://localhost:3000`, not `127.0.0.1`. `next dev` serves HMR, and so hydration, only to `localhost` unless `next.config` sets `allowedDevOrigins`. Both are secure contexts. Realtime is `http://localhost:3001`, the same host name, so the session cookie reaches it.

### Split machines (Docker and msb on one, Linux and the browser on the other)

Chosen layout on a Mac with Docker and `msb` plus a Linux VM: infra and host-agent on the Mac, scheduler, realtime, web, Playwright and Chromium in the VM. That is the internal-network shape in `docs/deploy.md`: host-agent binds each guest's noVNC port on the Mac's LAN address (`MICROSANDBOX_VNC_BIND`) and publishes that address as `host.vnc_host`. Web and realtime in the VM keep `MICROSANDBOX_VNC_HOST` at loopback, so the iframe stays on the app origin, and dial `host.vnc_host` for the frame and the websocket. Web gets `DESKTOP_MEMORY_HEADROOM_MIB=0` because its `/proc/meminfo` is not the guest's host. The guest's noVNC port and the forwarded Postgres and NATS ports are open to the LAN while the stack runs.

Copy the checkout to the app machine with `scripts/mirror.sh <source> <dest>`. It keeps the receiver's own `run/` and `artifacts/`, so `stack.sh down` there can still find its pids. It also carries the infra machine's `run/infra.env` and `run/secrets.env` across. A git worktree's `.git` file is copied as is, so git does not work in the copy, and `pnpm install` prints a husky warning there. Nothing here needs git.

Cold machine to a driven desktop, image already loaded and dependencies installed. On the Mac, from the repo root:

```bash
bash .cursor/skills/verify-kompyutah/scripts/stack.sh up          # 16 s
bash .cursor/skills/verify-kompyutah/scripts/stack-doctor.sh
```

In the VM:

```bash
bash <mount>/.cursor/skills/verify-kompyutah/scripts/mirror.sh <mount> ~/work/kompyutah
cd ~/work/kompyutah && mise x node@22 -- pnpm install --frozen-lockfile
export KOMPPAY_DIR=<komppay checkout> PAYMENT_SERVICE_DIR=<payment service checkout>   # optional, for billing
bash .cursor/skills/verify-kompyutah/scripts/stack.sh up          # about 10 s
bash .cursor/skills/verify-kompyutah/scripts/stack-doctor.sh
bash .cursor/skills/verify-kompyutah/scripts/drive.sh desktop-msb # 8 to 15 s to a live frame
```

Back on the Mac: `bash .cursor/skills/verify-kompyutah/scripts/msb-proof.sh <sandbox id>`. Measured end to end: about 40 s. The first time on a machine add the image build (about 6 minutes), the `msb image load` (about 20 s) and `scripts/browser/setup.sh` (installs `playwright-core` into `run/pw`).

Teardown: `stack.sh down` on the app machine, then on the infra machine. Down stops only recorded pids (by process group), the guests `msb-proof.sh` recorded (stopped, disks kept), and the compose services this launch started. Other compose projects on the same Docker keep running.

### Stack doctor

```bash
bash .cursor/skills/verify-kompyutah/scripts/stack-doctor.sh
```

One line per piece: Postgres (a real query checking `desktop` and `vault_item`), NATS `/healthz`, host-agent `/healthz`, and where the machine runs them, `msb doctor` and the desktop image, vault `/healthz`, scheduler `/healthz`, realtime `/healthz`, web `GET /` with `kompyutah` in the body, and the `host` row `local` seen in the last 30 s. Then the payment service `GET /healthz` at `PAYMENT_SERVICE_URL` (and a non-empty token), the fork at `NEXT_PUBLIC_ROBINHOOD_RPC_URL` with chain id `0x1237` (4663), and code at `KOMPPAY_ADDRESS` and at the $KOMP token. Billing and fork lines are `skip` when their env is empty. `STACK_REQUIRE_BILLING=1` turns those skips into FAILs. Exit 0 means every checked piece is up.

### Env

Sibling repos are found only through env: `KOMPPAY_DIR` (its `verify-komppay/run/fork.env` gives `FORK_RPC_URL`, `KOMPPAY_ADDRESS`, `KOMP_TREASURY`, `KOMP_BURN_BPS`, and its `fund.sh` and `mine.sh`) and `PAYMENT_SERVICE_DIR` (its `verify-payment-service/scripts/client-env.sh` gives `PAYMENT_SERVICE_URL` and `PAYMENT_SERVICE_TOKEN`). Set any of `PAYMENT_SERVICE_URL`, `PAYMENT_SERVICE_TOKEN`, `NEXT_PUBLIC_ROBINHOOD_RPC_URL` and `KOMPPAY_ADDRESS` by hand to override. Others: `STACK_PARTS`, `STACK_INFRA_HOST` (the infra machine's address, else discovered), `STACK_NODE` (default `mise x node@22 --`), `STACK_SERVICES`, `KOMPYUTAH_ORIGIN`, `STACK_HEADED=1` (show Chromium), `PLAYWRIGHT_CORE` (use another playwright-core).

### Browser drivers

`scripts/drive.sh <name>` runs `scripts/browser/<name>.mjs` with the stack env, in real Chromium from Playwright's build (new headless, `STACK_HEADED=1` for a window). Each run writes `artifacts/<name>/<time>/` with `steps.log`, `summary.json` (verdict and every check), screenshots, `console.txt`, `billing-summary-answers.json` (every billing summary answer the page got, with its time and plan end) and a Playwright `trace.zip`, and exits 0 only on PASS. Shared steps are in `scripts/browser/lib.mjs` (`signUp`, `openBilling`, `readPlanState`, `serverSummary`, `runDriver`), `scripts/browser/wallet.mjs` (the connect dialog and the burner) and `scripts/browser/komp-flow.mjs` (fund, pay through the page, read the payment back from the fork, wait for the plan).

- `plan`: sign up, open billing, record the plan.
- `desktop-msb`: [features/desktop-msb.md](features/desktop-msb.md).
- `billing-komp`, `komp-short`, `komp-no-gas`, `komp-allowance`, `komp-reorg`, `paid-limits`, and `burner-prod` through `scripts/prod-burner.sh`: [features/billing-komp.md](features/billing-komp.md).
- `billing-card`: [features/billing-card.md](features/billing-card.md).
- `vault-e2e.sh`: [features/vault.md](features/vault.md). For standalone `apps/vault` service proofs, HashiCorp Vault Transit, and BFS formal verification, use [verify-vault](../verify-vault/SKILL.md).

## From cold machines to every proof

One path, in the order to run it. Machine A has Docker and `msb` (here a Mac), machine B is Linux with the browser (here the Ubuntu VM). One machine with everything runs every step there with `STACK_PARTS="infra agent app"`. Use the same checkout on both: B mirrors A's.

What the sibling skills must have done first, on B unless noted:

- komppay (`KOMPPAY_DIR`): `verify-komppay/scripts/fork.sh` once, so `run/fork.env` exists. `fresh-fork.sh` below restarts it.
- payment service (`PAYMENT_SERVICE_DIR`): `verify-payment-service/scripts/db.sh up` on A once (its Postgres), then `scripts/launch.sh` on B with `KOMPPAY_DIR` exported. Its `run/secrets.env` holds the webhook key `billing-card` signs with. `fresh-fork.sh` relaunches it.

On A, from the repo root, once per machine: `mise x node@22 -- pnpm install --frozen-lockfile` and `bash .cursor/skills/verify-kompyutah/scripts/desktop-image.sh`. Then:

```bash
bash .cursor/skills/verify-kompyutah/scripts/stack.sh up          # infra and host-agent
```

On B (`<mount>` is A's checkout as B sees it):

```bash
bash <mount>/.cursor/skills/verify-kompyutah/scripts/mirror.sh <mount> ~/work/kompyutah
cd ~/work/kompyutah && mise x node@22 -- pnpm install --frozen-lockfile
export KOMPPAY_DIR=<komppay checkout> PAYMENT_SERVICE_DIR=<payment service checkout>
bash .cursor/skills/verify-kompyutah/scripts/fresh-fork.sh       # fork at the head, service relaunched, about 30 s
bash .cursor/skills/verify-kompyutah/scripts/stack.sh up         # db:migrate, scheduler, realtime, next dev
STACK_REQUIRE_BILLING=1 bash .cursor/skills/verify-kompyutah/scripts/stack-doctor.sh
D=.cursor/skills/verify-kompyutah/scripts/drive.sh
bash $D billing-komp      # fresh burner while the fork is under 10 minutes old
bash $D komp-short
bash $D komp-no-gas
bash $D komp-allowance
bash $D komp-reorg        # rolls the shared fork back
bash $D paid-limits       # pays, then boots a desktop as the paid user
bash $D billing-card
bash $D desktop-msb
bash .cursor/skills/verify-kompyutah/scripts/prod-burner.sh      # production build, no Burner Wallet
```

Back on A, for each sandbox id the desktop drivers print: `bash .cursor/skills/verify-kompyutah/scripts/msb-proof.sh <sandbox id>`.

`stack.sh up` on B reads `KOMPPAY_DIR` and `PAYMENT_SERVICE_DIR` when it starts `next dev`. `NEXT_PUBLIC_ROBINHOOD_RPC_URL` (the fork's `FORK_RPC_URL`) and `NEXT_PUBLIC_KOMP_BURNER=1` are inlined then, so changing either needs `stack.sh down` and `up` on B. A later `fresh-fork.sh` needs no web restart.

The $KOMP drivers pick the burner by the fork's age (`FORK_STARTED_AT`): a key the page makes itself while the fork is under 10 minutes old, else a warmed anvil dev key. `summary.json` says which (`burner.mode`). See features/billing-komp.md. To prove the fresh path on demand, run `fresh-fork.sh` right before the driver.

Env the drivers read: `KOMPPAY_DIR`, `PAYMENT_SERVICE_DIR` (or `PAYMENT_SERVICE_URL` and `PAYMENT_SERVICE_TOKEN`), `BURNER_MODE` (`auto`, `fresh`, `warmed`), `BURNER_FRESH_MAX_AGE_S` (600), `BILLING_KOMP_MONTHS` (1), `BILLING_GRANT_TIMEOUT_MS` (240000), `REORG_FREE_TIMEOUT_MS` (240000), `DESKTOP_BOOT_TIMEOUT_MS` (300000), `PROD_PORT` (3002), `STACK_HEADED=1`.

Moving the stack to another checkout that keeps the same Docker volumes: copy the old checkout's `run/secrets.env` into the new checkout's skill folder on A (`mirror.sh` carries it to B) before `stack.sh up` on B. Better Auth encrypted its JWKS with that `BETTER_AUTH_SECRET`; a new secret makes every session lookup answer 500 "Failed to decrypt private key".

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

Mocks are not used for home, sign-in, docs, the desktop, or billing. The desktop guest is unproven when `msb doctor` fails. Say so. A desktop is proven only by all three of: the row `running` in Postgres, the sandbox in `msb ls --running`, and a screenshot of a painted noVNC frame. Do not claim a VNC frame from the redirect alone.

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
- `bash .cursor/skills/verify-kompyutah/scripts/stack.sh up|down|status`
- `bash .cursor/skills/verify-kompyutah/scripts/stack-doctor.sh`
- `bash .cursor/skills/verify-kompyutah/scripts/vault-e2e.sh`
- `bash .cursor/skills/verify-kompyutah/scripts/drive.sh plan|desktop-msb|billing-komp|komp-short|komp-no-gas|komp-allowance|komp-reorg|paid-limits|billing-card`
- `bash .cursor/skills/verify-kompyutah/scripts/fresh-fork.sh`
- `bash .cursor/skills/verify-kompyutah/scripts/prod-burner.sh`
- `bash .cursor/skills/verify-kompyutah/scripts/msb-proof.sh <sandbox id>`
- `bash .cursor/skills/verify-kompyutah/scripts/desktop-image.sh [--force]`
- `bash .cursor/skills/verify-kompyutah/scripts/mirror.sh <source> <dest>`
- Perf timing: `node scripts/perf/time-command.mjs --times 5 --label tsc -- mise exec -- pnpm exec tsc --noEmit --incremental false`
- In-process baseline: `node scripts/perf/in-process.mjs`

Perf numbers are local to the machine that recorded them. They are not a CI job. Record median, min, max, error count, and that the timed command exited 0.
