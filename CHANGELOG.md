# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- **NATS clients send credentials that are embedded in `NATS_URL`**: `natsConnectOptions()` in `@kompyutah/contracts` parses the URL. A username alone is the token. A username and password are user and pass. Both are percent-decoded. The `servers` value is host and port only. The host-agent, scheduler, scheduler control, realtime, desktop facts, and host RPC connect with that object. Realtime still honors `deps.natsServers`.
  - **Reason**: nats.js 2.29.3 does not read userinfo from the server URL. `connect({ servers })` against an auth-required server fails with `AUTHORIZATION_VIOLATION`, which blocks the devel deploy.
  - **Progress**: Done. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test packages/contracts/src/nats-connect.test.ts` passed (5 tests). Against `nats-server --auth` on `127.0.0.1:4223`, `connect({ servers: "nats://<token>@127.0.0.1:4223" })` failed with `AUTHORIZATION_VIOLATION`. The same URL through `natsConnectOptions()` published and received `ok`. A connect with no token failed with `AUTHORIZATION_VIOLATION`. `pnpm lint` and `pnpm typecheck` passed. `pnpm build` completed, 23 static pages.

### Changed

- **Free allows 1000 MCP tool calls per UTC day**: `PLAN_CATALOG.free.dailyMcpCallsLimit` is 1000. Production enforcement, the pricing card, the FAQ, the README plan table, and the product plan table use that number. Development still clears the cap.
  - **Reason**: 30 calls ends the first real task. Personal stays locked, so free is the only plan a person can use. 1000 covers a workday of agent use and still stops a runaway loop on the 2 vCPU guest.
  - **Progress**: Done. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test apps/web/lib/plans.test.ts` passed (2 tests). Production keeps `dailyMcpCallsLimit` at 1000. Development still clears it. `GET /` returned 200. The free plan list contained `1000 MCP tool calls per day` and did not contain `30 MCP tool calls per day`. Opening the FAQ question "is it free to try?" showed `1000 mcp tool calls per day`.

- **The Next.js app lives in `apps/web`**: Package `@kompyutah/web` owns `app/`, `components/`, `server/`, `lib/`, `public/`, and `next.config.ts`. Root `pnpm dev`, `pnpm build`, `pnpm start`, `pnpm typecheck`, and `pnpm db:*` still run from the repository root and delegate to that package. `apps/web/scripts/next.mjs` reads the repo root `.env` through `applyEnvFile`, then starts Next with that process environment. `turbopack.root` and `outputFileTracingRoot` are the repository root. `@/` from `scripts/resolve-app.mjs` resolves inside `apps/web`.
  - **Reason**: host-agent, scheduler, and realtime already live under `apps/`. The Next.js app was the only process mixed into the workspace root.
  - **Progress**: Done. The route file list is unchanged, 25 files, sha256 `b5e5d9cc8a4ba178811a83a26159a96e05552d760eead68b8dabc89a7c4f8276`. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test apps/web/server/load-process-secrets.test.ts apps/web/lib/security-headers.test.ts apps/web/server/lib/desktop-vnc/url.test.ts` passed (26 tests). `mise exec -- pnpm exec tsc --noEmit --incremental false -p apps/web` and `mise exec -- pnpm exec tsc --noEmit --incremental false -p tsconfig.json` passed. `pnpm lint` passed. `pnpm build` completed, 23 static pages. With `VAULT_ADDR` unset, `pnpm dev` served `GET /` 200. The body was 190486 bytes and contained `kompyutah` and `open your desktop`. `GET /auth/sign-in` returned 200. `GET /desktop` returned 307 to `/auth/sign-in?redirectTo=%2Fdesktop`. `GET /docs` returned 200. An empty local Vault still returns 404 from `loadProcessSecrets` and stops boot.

- **The Next.js maintenance interval is gone**: `server/lib/desktop-maintenance.ts` is deleted. `pauseIdleDesktops` and `reconcileDesktops` are deleted with it. Reading a desktop still reconciles that one row through `syncSandboxStatus`. Idle pause stays on the scheduler.
  - **Reason**: Nothing imported the interval after it left `instrumentation.ts`. The two functions had no other caller.
  - **Progress**: Done. `rg desktop-maintenance` and `rg pauseIdleDesktops` find nothing outside this changelog.

- **Writings name the host-agent, scheduler, and realtime process**: README, CONTRIBUTING, PRODUCT, and the microsandbox guide no longer say the Next.js process starts the microVM or holds the VNC websocket. Local setup uses `mise run infra` and `mise run dev`. `next.config.ts` no longer lists the microsandbox packages in `serverExternalPackages`. `nats` stays there.
  - **Reason**: Those sentences described the app before guest I/O, idle pause, and the browser stream moved out of Next.js.
  - **Progress**: Done. Compared with `mise.toml`, `lib/realtime-origin.ts`, and `server/lib/desktop-vnc/url.ts`.

### Added

- **Each process loads secrets once at boot**: `loadProcessSecrets()` in `server/load-process-secrets.ts` runs from `instrumentation.ts`, `apps/realtime/src/main.ts`, `apps/scheduler/src/main.ts`, `apps/scheduler/src/control.ts`, and `apps/host-agent/src/main.ts`. When `VAULT_ADDR` is set, the process GETs KV v2 `secret/data/kompyutah` with `VAULT_TOKEN` and copies those strings onto `process.env`. When `VAULT_ADDR` is unset, it reads `.env` and does not override variables that are already set. Both paths then call `parseServerEnv`, the same `cleanEnv` spec that `server/env.ts` uses. A missing required key or a failed Vault read stops the process. `packages/domain` does not import the loader. Route handlers do not call it.
  - **Reason**: Control, realtime, the scheduler, and the host-agent have to read secrets once at process start from the Vault already in this Compose project, and keep the current `.env` boot when `VAULT_ADDR` is unset.
  - **Progress**: Done. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test server/load-process-secrets.test.ts` passed (5 tests). A missing `DATABASE_URL` exited 1 from an env file and from Vault. A present `DATABASE_URL` matched `parseServerEnv`. A Vault value replaced the same key from the file. With `VAULT_ADDR=http://127.0.0.1:8200`, control (`next dev` on port 3000), realtime (port 3001), the scheduler, and the host-agent all started. `GET /` returned 200. After `docker stop kompyutah-vault-1`, those four processes were still alive and `GET /` returned 200. A new host-agent with `VAULT_ADDR` set exited 1 with `ECONNREFUSED` to `127.0.0.1:8200`. With `VAULT_ADDR` unset, control `GET /` returned 200, and the host-agent, scheduler, and realtime process each logged ready. One pair, 0 HTTP errors, both responses were 200 and the body was 190229 bytes inside the timer. `.env` boot was 1318.6 ms. Vault boot was 1344.7 ms. The Vault path was 26.1 ms slower. Load averages were 7.70, 4.63, and 4.00 before the pair and 9.01, 5.06, and 4.16 after it, on 10 cores. `mise exec -- pnpm exec tsc --noEmit --incremental false` passed in 10.93 s (1 run, 0 errors).

- **Idle pause ticks outside Next.js**: `@kompyutah/scheduler` holds session lock `pg_try_advisory_lock(14012, 6)`. The process that does not get the lock does not tick. The lock is free when that session disconnects. Each tick reads `running` desktops placed on host `local`. A null `host_id` counts as local. `desktopIsIdle` and `DESKTOP_IDLE_MS` (default `1_200_000`) decide which rows are idle. The holder publishes one `ensure-paused` on `cmd.host.local` and sets that row to `paused`. It clears `vnc_url`. It leaves `host_id` and `last_active_at` unchanged. A later tick in that idle window does not publish again. `@kompyutah/db` owns the Postgres pool and `createLockClient()`. `server/db/index.ts` builds the Next.js client on that pool with the existing schema. Desktop and host tables stay in `server/db/app-schema.ts`. `instrumentation.ts` no longer calls `startDesktopMaintenance()`. `mise run dev` starts the fake host-agent and one scheduler. Run two schedulers with `DATABASE_URL=postgres://kompyutah:kompyutah@localhost:5432/kompyutah DESKTOP_IDLE_MS=1000 DESKTOP_RECONCILE_MS=400 node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs apps/scheduler/src/main.ts` in two terminals. Run one control process with `DATABASE_URL=postgres://kompyutah:kompyutah@localhost:5432/kompyutah node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs apps/scheduler/src/control.ts`.
  - **Reason**: The Next.js server started idle pause on an interval. Two app processes could both pause one desktop. One session has to own the tick, and the host-agent does not write the desktop row.
  - **Progress**: Done. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test --test-concurrency=1 apps/scheduler/src/tick.test.ts` passed (2 tests). In one process, two loops and one idle desktop published one `ensure-paused`. After that loop's connection closed, the other loop's next tick in the same window published nothing. After the row was `running` again, the other loop published the next `ensure-paused`. Live, two scheduler processes and `apps/scheduler/src/control.ts` ran against local Postgres and NATS. `DESKTOP_IDLE_MS` was `1000`. The control process parsed 1 `ensure-paused` for that desktop. The row ended `paused` on host `local`. One process logged `locked: true` and the other logged `locked: false`. Pause count 1, one run, 0 errors. Load averages were 2.64, 4.01, and 3.96 on 10 cores. The count is messages received, so CPU load does not raise it. The second session did not hold the lock, so it did not publish. `rg startDesktopMaintenance instrumentation.ts` found nothing. `mise exec -- pnpm exec tsc --noEmit --incremental false` passed in 9363.6 ms (1 run, 0 errors). This run did not boot the Next.js app.

- **Desktop events and the VNC websocket leave Next.js**: Package `@kompyutah/realtime` listens on port 3001. It subscribes to `fact.desktop.*` and writes each payload to the SSE clients for that desktop. The first SSE event is still the sync read from `getStreamSyncPayload`. Facts follow. A missed fact is repaired when the client reconnects and the sync read runs again. There is no JetStream consumer and no audit poll. Control publishes the same event payload with `publishDesktopFact` on `fact.desktop.{desktopId}`. The in-process `EventEmitter` in `server/lib/desktop-events.ts` is deleted. `installVncUpgradeHook()` is removed from `instrumentation.ts`. The websocket reads `host.vnc_host` through `desktop.host_id` and dials `desktop.vnc_port`. It uses `127.0.0.1` only when that host row names it. A row with no VNC host is refused. When `msb doctor` exits non-zero, the upgrade finishes the websocket handshake, sends one canned frame, and closes without dialing. `mise run dev` starts this process with Next.js and the host-agent.
  - **Reason**: The Next.js process held the desktop event bus and the VNC upgrade. The browser connections have to live in another process, and that process has to dial the host named on the desktop row.
  - **Progress**: Done. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test apps/realtime/src/doctor.test.ts server/lib/desktop-facts.test.ts server/lib/desktop-vnc/gate.test.ts server/lib/desktop-vnc/upgrade-handler.test.ts server/lib/desktop-vnc/url.test.ts lib/security-headers.test.ts` passed (35 tests). A second NATS connection received the published audit on `fact.desktop.<id>`. The upgrade test for a row with `vncHost` `host-a` dialed `ws://host-a:5901/websockify` and did not dial `host-b` or `127.0.0.1`. The fake upgrade test received the canned frame and dialed nothing. `scripts/perf/desktop-fact-sse.ts` one run, 20 samples, 0 errors, 20 SSE bodies contained the published audit id inside the timer, min 0.6645 ms, p50 0.7732 ms, max 5.5356 ms, while load averages were 4.20, 4.49, and 4.12 on 10 cores. `mise exec -- pnpm exec tsc --noEmit --incremental false` passed in 10679 ms (1 run, 0 errors). `uname` via `msb doctor` is arm64. `msb doctor` passed (Host setup is ready, libkrun). The realtime process logged `{"ready":true,"port":3001,"vnc":"dial"}`. `GET` upgrade of `/api/desktop/vnc/desk/websockify` on `127.0.0.1:3001` returned `HTTP/1.1 401 Unauthorized`. The same upgrade on port 3000 returned `ECONNREFUSED`. The listener command was `apps/realtime/src/main.ts`. No guest was started. No VNC frame was observed. Publisher pid 39508 and subscriber pid 39492 were separate node processes. The subscriber printed the audit body for `fact.desktop.live-proof`. The browser audit list was not driven. Next.js was not running.

- **The host-agent answers guest I/O over NATS**: Package `@kompyutah/host-agent` subscribes to `rpc.host.local`. The default mode is fake. One desktop id always gets sandbox id `fake-` plus that id. A second `ensure-running` stays `running`. A second `ensure-paused` stays `paused`. `status` and `observe` return that phase. `shell` returns stdout `ok`, an empty stderr, and exit code 0, and does not run a shell. `parseHostGuestRequest` and `parseHostGuestReply` live in `@kompyutah/contracts`. Invalid requests throw. `getDesktopRuntime()` returns the E2B adapter only when `DESKTOP_RUNTIME=e2b`. Otherwise it asks the host-agent. The in-process `createMicrosandboxRuntime` call is gone from that function. Start and pause still write the desktop row, including host id `local`, after the reply. A silent host is `DesktopRuntimeError` 502. `mise run dev` starts `pnpm dev` and the fake agent, and kills only the pids it recorded. `mise run dev:msb` runs `msb doctor` first and exits non-zero without starting the agent when doctor fails. The agent does not open Postgres.
- **The scheduler places a desktop on a host with a free slot**: `@kompyutah/scheduler` keeps the latest `HostCapacity` from `fact.host.{hostId}.capacity`. `rememberHostCapacity` keeps the newer `seenAt`. A fact older than `HOST_CAPACITY_HEARTBEAT_MS` (3 seconds) is not a candidate. `pickHost` walks fresh facts in host id order and calls `admitRunningDesktop` with that fact's `running`, `maxRunning`, `memAvailableMib`, and `vmMemoryMib`. Headroom is 0. The first fact with `running < maxRunning` is the placement. `startPlacedDesktop` inserts one desktop for the user, sets `host_id` and `status` to `running`, and publishes `ensure-running` on `cmd.host.{hostId}`. A second start returns that same row. The insert uses `ON CONFLICT` on `user_id`. `desktop_user_id_unique` stays. A start with no fresh host that has a free slot writes no row and returns `No host has a free slot.` The scheduler process subscribes to `fact.host.*.capacity` and logs fresh host ids on each tick. The fake host-agent reads `HOST_ID` (default `local`), `HOST_MAX_RUNNING` (default 7), and `HOST_HEARTBEAT_MS` (default 1000). It publishes the capacity fact on that interval and after each command on `cmd.host.{hostId}`. A second `ensure-running` for the same desktop id does not raise `running`. The agent does not open Postgres. `apps/scheduler/src/control.ts` subscribes to `cmd.host.>` so one process records every host.
  - **Reason**: Placement has to follow each host's latest capacity fact. A process-local memory read cannot see a second host, and a host with no fresh fact must not receive a new desktop.
  - **Progress**: Done. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test --test-concurrency=1 apps/scheduler/src/place.test.ts apps/host-agent/src/capacity.test.ts` passed (4 tests). `pickHost` chose `host-b` when `host-a` was at 7 and `host-b` had a free slot, and chose `host-a` while that host still had a slot. A stale fact with a free slot was not a candidate when the fresh host was full. A fact exactly 3 seconds old stayed a candidate. Two parallel starts and a third start for one user left 1 desktop on the first host, and `desktop_user_id_unique` was still present. Live, one run, 0 errors: `apps/scheduler/src/place.live.test.ts` accepted 14 desktops. The 8th landed on `host-b-9d8c9a7d-ba6c-485f-8b81-e1bc7d440214`. The 15th returned `No host has a free slot.` and wrote no row. Each host had 7 rows. After `host-a` stopped and its fact went stale, later starts landed on `host-b`. The control process count was 1. Load averages were 2.34, 3.18, and 3.56 on 10 cores. The count is desktops placed from capacity facts, so CPU load does not raise it. The limiter is `maxRunning` 7 on each fact, and 7 plus 7 is 14. The fake agents started with `DATABASE_URL` unset. Placement used `startPlacedDesktop`. The browser was not signed in. This run did not start a microsandbox guest. `apps/scheduler/src/tick.test.ts` still passed (2 tests). `mise exec -- pnpm exec tsc --noEmit --incremental false` passed in 11106.6 ms (1 run, 0 errors).

- **A ready snapshot is one object in the RustFS bucket `snapshots`**: `uploadSnapshot` puts the bytes at the key `desktop_snapshot.id`, then saves that row. A second put of the same id overwrites the object and replaces that one row. If the put throws, the previous row stays, including its name. `createRustfsSnapshotBucket` signs S3 requests for `http://127.0.0.1:9000` with the local RustFS key. `ensureBucket` creates `snapshots` when it is missing. `apps/host-agent/src/snapshot-live.ts` uploads a fixture, reads it back, deletes it, and times an 8 MiB put. The desktop snapshot HTTP handlers are unchanged. `captureMicrosandboxCheckpoint` still returns a snapshot id string. The guest export is unproven.
  - **Reason**: The snapshot bytes belong in one object keyed by the snapshot id. The `desktop_snapshot` row stays the metadata. A failed put must not replace that row.
  - **Progress**: Done for the bucket client and the upload function. The guest export is unproven. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test apps/host-agent/src/snapshot-store.test.ts` passed (2 tests). The live script returned `fixtureEqual` true for 28 bytes, sha256 `4bd5d357f10f159a0b7d678aa0395e31f4b3176f80a91128c3b84c1a9be99dc7`, `fixtureCount` 1, and `goneAfterDelete` true. The 8 MiB put took 191.474 ms (1 run, 0 errors). The following read returned 8388608 bytes with sha256 `bdf23837181f5808331800c1ae2b4f7d7a839536b10d58491471c50dde23833a`, matching the buffer that was sent. The second put left `objectCount` 1. Load averages were 3.92, 3.70, and 3.98 on 10 cores. `mise exec -- pnpm exec tsc --noEmit --incremental false` passed in 10.96 s (1 run, 0 errors). No guest disk was saved.

- **NATS subjects and payload parsers live in `@kompyutah/contracts`**: `cmdHostSubject`, `rpcHostSubject`, `factDesktopSubject`, and `factHostCapacitySubject` build `cmd.host.{hostId}`, `rpc.host.{hostId}`, `fact.desktop.{desktopId}`, and `fact.host.{hostId}.capacity`. An empty id throws. `parseDesktopCommand` and `parseHostCapacity` turn unknown JSON into the `@kompyutah/domain` types. A payload missing `commandId` throws. An unknown action throws. The `nats` client is a dev dependency of this package, used by its tests. `server/` and `app/` do not import `nats` or `@kompyutah/contracts`. `.gitignore` ignores `node_modules` in nested directories as well as the repo root.
  - **Reason**: Later processes have to share the subject strings and the parse of `DesktopCommand` and `HostCapacity`. The Next.js process does not publish yet.
  - **Progress**: Done. `curl -fsS http://127.0.0.1:8222/healthz` returned 200. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test packages/contracts/src/parse.test.ts packages/contracts/src/nats.test.ts` passed (7 tests). Publish-and-receive p50 was 0.7621 ms (20 samples, 0 errors, 20 payloads matched inside the timer, min 0.5858 ms, max 42.7272 ms). `node scripts/perf/in-process.mjs` median was 0.0026 ms (20 samples, 0 errors). `mise exec -- pnpm exec tsc --noEmit --incremental false` passed.
- **Each desktop row names the local host**: Table `host` stores the host id, agent URL, VNC host, max running count, and last seen time. `desktop.host_id` references `host.id` and is nullable, so existing insert paths still compile. Migration `0007_silly_luckman` inserts host `local` with agent URL `http://127.0.0.1`, VNC host `127.0.0.1`, and max running 7, then sets every null `desktop.host_id` to `local`. The insert uses `ON CONFLICT ("id") DO NOTHING`. A start sets `host_id` to `local` when the column is null. Admission still uses `DESKTOP_MAX_RUNNING` and local memory.
  - **Reason**: Every desktop row has to point at the one machine that runs it. This machine is host `local`. The row is enough for a later process to find that machine.
  - **Progress**: Done. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test server/db/host-placement.test.ts` passed (1 test). The backfill set `host_id` to `local`. Running the insert again left one host row. Two concurrent updates, `UPDATE desktop SET status = 'starting' WHERE id = $id AND status = 'stopped'`, changed 1 row and 0 rows. A second `pnpm db:migrate` left 1 host row and 8 rows in `drizzle.__drizzle_migrations`. `SELECT count(*) FROM desktop WHERE host_id IS NULL` returned 0. The applying migrate took 933.1 ms (1 run, 0 errors) while load averages were 4.30, 5.85, and 5.53 on 10 cores. Before that run the host table was absent and the migrations table had 7 rows. After it, migration id 8 has `created_at` 1797199303486 and host `local` exists. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test 'server/lib/**/*.test.ts'` passed (80 tests). `mise exec -- pnpm exec tsc --noEmit --incremental false` passed (1 run, 11492 ms, 0 errors). msb was not used.

- **Desktop admission rules live in `@kompyutah/domain`**: The pure helpers from `server/lib/desktop-lifecycle.ts` now live in that package, and the server file re-exports them. The package defines `DesktopPhase` (`stopped`, `starting`, `running`, `pausing`, `paused`, `error`), `HostRecord`, `Placement`, `DesktopCommand`, and `HostCapacity`. `ObservedSandbox` moved there too. `server/lib/desktop-runtime/types.ts` re-exports it. HTTP `DesktopStatus` still has no `pausing` value.
  - **Reason**: Admission and idle rules have to be shared by later processes that must not import Next.
  - **Progress**: Done. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test server/lib/desktop-lifecycle.test.ts` passed (14 tests). `mise exec -- pnpm exec tsc --noEmit --incremental false` passed in 10458.9 ms (1 run, 0 errors). The devel baseline on this machine is a median of 9928.5 ms over 5 runs, range 9782 to 11684.2. `GET /` returned 200 and contained `open your desktop`. `GET /auth/sign-in` returned 200. Cleanup stopped the dev server this run started.

- **Local Compose stack for NATS, RustFS, and Vault dev**: Root [compose.yaml](compose.yaml) keeps Postgres 17 and adds NATS (`nats:2-alpine`, JetStream, monitor `:8222`; the distroless `nats:2` tag has no shell for an HTTP health probe), HashiCorp Vault in dev mode (`kompyutah-dev` root token), and RustFS on `:9000` / console `:9001`, each with health checks. `mise run infra` runs `docker compose -p kompyutah up -d --wait`. [.env.example](.env.example) documents optional `NATS_URL`, RustFS, and `VAULT_ADDR` comments only; the app still reads `DATABASE_URL` for datastore access.
  - **Reason**: Future platform work needs NATS, object storage, and secrets beside Postgres without copying production server wiring into the Next.js app yet.
  - **Progress**: Done. `docker compose -p kompyutah config` lists four services with health checks. `mise run infra` waits until all are healthy.

- **A scripted way to prove the local app**: `.cursor/skills/verify-kompyutah` launches Postgres and `pnpm dev`, doctors `GET /`, and records home, sign-in, docs, and the signed-out desktop gate. `scripts/perf/time-command.mjs` and `scripts/perf/in-process.mjs` time a command or a local call so later branches can compare a median.
  - **Reason**: Desktop scaling work needs a check a reviewer can rerun against the real server. A unit test does not show that the home page and sign-in screen still render.
  - **Progress**: Done. `node --test .cursor/skills/verify-kompyutah/scripts/doctor.test.mjs` passed. `launch.sh` served `GET /` (doctor ok, heading `kompyutah`, link `open your desktop`). `/auth/sign-in` returned 200 with an email field. Cleanup left `artifacts/home/home.html`. One-run baselines on this machine: `docker compose up -d postgres` 2223.9 ms and healthy on the next inspect; `pnpm db:migrate` on an already-migrated database median 607.1 ms (5 runs, 603.8–627.2, 0 errors); `tsc --noEmit --incremental false` median 9928.5 ms (5 runs, 9782–11684.2, 0 errors); dev until `GET /` 4167.4 ms (1 run); in-process call median 0.0035 ms (20 samples, 0 errors).

### Fixed

- **Verification launch stays up and uses the kompyutah Compose project**: `launch.sh` starts Next.js in a new session so the process remains after the script exits. `launch.sh`, `doctor.sh`, and `cleanup.sh` call `docker compose -p kompyutah`. The desktop map notes that a realtime process serves the audit stream and the VNC websocket on port 3001, and that snapshot checkpoints can appear in the console. The signed-out `/desktop` redirect is unchanged.
  - **Reason**: The dev process died when the launcher exited, and Compose from a worktree looked up a project named after that directory instead of the running Postgres.
  - **Progress**: Done. `node --test .cursor/skills/verify-kompyutah/scripts/doctor.test.mjs` passed. After `launch.sh` exited, `doctor.sh` was ok and the recorded pid was still the listener. `GET /` was 200 with `kompyutah` and `open your desktop`. `/auth/sign-in` was 200 with an email field. `/docs` was 200 with `connect an agent to your desktop.` and `back to kompyutah`. Signed-out `/desktop` landed on `/auth/sign-in?redirectTo=%2Fdesktop`. From the p1 worktree, Compose without a project name failed and `docker compose -p kompyutah exec postgres pg_isready` succeeded. No session, so the console and a VNC frame were not opened. Machine is darwin arm64.
- **The two-host placement test reads the CPU count from Node**: `place.live.test.ts` uses `os.availableParallelism()` and passes `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET` into the spawned host-agent. It leaves `DATABASE_URL` set.
  - **Reason**: `sysctl -n hw.ncpu` fails on Linux, so the live placement test never reached the assertions. Later boot reads those auth keys before it connects.
  - **Progress**: Done. On Linux with local Postgres and NATS, `place.live.test.ts` accepted 14 desktops and refused the 15th with `No host has a free slot.`

- **Restore, pause, and handoff leave the current sandbox until the replacement is ready**: Restore builds the new sandbox first. The desktop row updates after that sandbox is ready, and then the old sandbox stops. A failed restore leaves the old sandbox and the row unchanged. Microsandbox restore uses `RestoreBuilder`, a new sandbox name, and a VNC port stored in `desktop.vnc_port`. Migration `0006` adds that column. The VNC proxy reads the stored port. A row with no port uses the hashed port. A full checkpoint calls `snapshotWith` and `.full()`. A filesystem checkpoint uses the default capture and is rejected unless the saved scope is disk. `kill` calls `stopWithTimeout` for 30 seconds, then `killWithTimeout`. A pause that is still `draining` after the stop bound throws. A `pausing` row older than 60 seconds returns to `running` when the VM is still up. A second start while `starting` is inside that window returns 409. A `starting` row with no sandbox stays until the window ends, then becomes `error`. Checkpoint delete removes the row after the runtime deletes the snapshot or confirms it is already gone. The event stream returns before subscribe when the request aborted during the sync read. VNC input from a viewer who holds control updates `last_active_at` at most once a minute. Release clears takeover and leaves help requests pending. The console keeps the event stream open while the tab is hidden, sets today's call count from the server sync, and refetches once after UTC midnight. The `Agent resumed` toast appears when the help queue is empty and nobody holds control. View-only teammates do not see Done or Can't do this.
  - **Reason**: Restore stopped the current sandbox before the new one was ready. A draining pause could report success. A second start could boot another sandbox. A failed checkpoint delete removed the row. An aborted event stream subscribed after the sync read. Release marked every pending help request resolved.
  - **Progress**: Done. `mise exec -- pnpm lint`, `mise exec -- pnpm exec tsc --noEmit --incremental false`, and the node test command passed. 112 tests passed. Restore and checkpoint capture were not run on a live VM. This machine has no `/dev/kvm`.

- **Workspace and Notes open `$HOME`**: The top bar, dock, and Openbox menu open `$HOME/workspace` with `pcmanfm` and `$HOME/notes` in a terminal. Super+E runs `bash -lc 'pcmanfm "$HOME/workspace"'`.
  - **Reason**: The microsandbox image runs as root and `start-desktop.sh` sets `HOME=/root`. The E2B image runs as `agent` with `HOME=/home/agent`. The old `/home/agent` path misses the folders created under `$HOME`.
  - **Progress**: Done. Both image targets were rebuilt. With `HOME=/root`, Workspace opens `/root/workspace` and Notes opens `/root/notes`. As `agent`, those folders are under `/home/agent`. Super+E opens the workspace folder. The image was not rebuilt after the Super+E edit.

- **Account settings omit closed email actions, and the homepage names the client**: Account settings show name and avatar. Change email is omitted. An account with no credential provider sees "Password sign-in is not offered for this account." Credential accounts still use the change-password form. The hero copies the Cursor `mcp.json` snippet. The toast says "Cursor mcp.json copied" and "See /docs for other clients." The storyboard copy button writes the MCP endpoint. The toast says "MCP endpoint copied".
  - **Reason**: Account settings offered change email. An account without a password could request a reset, and the server returns 404 for that route. The hero toast said to paste Cursor JSON into Claude Desktop. The storyboard toast said the endpoint was copied while the button wrote the JSON.
  - **Progress**: Done. `mise exec -- pnpm exec tsc --noEmit --incremental false` and `mise exec -- pnpm lint` passed. These components have no unit test file. Server email routes are unchanged.

- **Operator access no longer sees private desktops or typed audit text**: A private desktop is open only to its owner. Organization owners and admins no longer view, stream, or take over it. Shared desktops stay open to members and admins as before. `desktop_type` and `desktop_shell` audit summaries store the action and a character count, plus exit or blocked flags. Key presses store a character count. Screenshot and submit-code failures no longer write the runtime error text into `desktop_audit_log.summary`. `scripts/scrub-audit-summaries.ts` can rewrite older rows. It was not run.
  - **Reason**: Audit rows kept the first characters of typed text and shell commands, and org admins could open a teammate's private VNC stream.
  - **Progress**: Done. `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test 'server/lib/**/*.test.ts' 'lib/**/*.test.ts'` passed (88 tests). The scrub script was not run. Existing database rows stay until someone runs it.

- **A desktop the app paused stays paused when microsandbox reports Crashed**: Pause writes `pausing` before `requestStop` and `stopWithTimeout` (30s, no `kill`). Reconcile maps an observed `stopped` or `paused` VM to `paused` while the sandbox record exists. It maps `crashed` to `paused` only when the row is `paused` or `pausing`, and leaves `pausing` alone while the VM is still running. A `crashed` VM whose row is `running` still becomes `error`. Reconcile no longer calls `pause` when it sees a resident pause. Opening an `error` row whose sandbox is `crashed` resumes that sandbox instead of treating it as missing. Idle still uses epoch milliseconds against `DESKTOP_IDLE_MS` (default 20 minutes): 16 minutes is not idle.
  - **Reason**: After the desktop reliability deploy, Linux `msb stop` ended runs with `termination_reason=InternalError` and status `Crashed`. The next reconcile tick turned every paused desktop into `error` and cleared `vnc_url`. The same tick also called `runtime.pause()` for any sandbox it observed as `paused`, which stopped two more VMs with no audit row. One of those had been active 16 minutes earlier, under the idle window, so idle-pause did not select it.
  - **Progress**: Done. `pnpm typecheck` and the node test suite passed. microsandbox was not run here: this VM has no `/dev/kvm`.

- **Coolify installs use pnpm 10.34.6**: `package.json` sets `packageManager` to `pnpm@10.34.6` and `license` to `MIT OR Apache-2.0`. The lockfile is unchanged.
  - **Reason**: Dependabot's overrides live in `pnpm-workspace.yaml`. pnpm 10 writes them into `pnpm-lock.yaml`, and pnpm 9 does not read that workspace file, so `pnpm install --frozen-lockfile` fails with `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`. With no `packageManager` field, Railpack selects pnpm 9 from `lockfileVersion` 9.0 (9.15.9 on Railpack 0.46.1), including when Coolify sets Node 24. Current Railpack installs pnpm from that field through Mise, not Corepack. Corepack is only used when `packageManager` names npm or Yarn. This repo has no Railpack, Nixpacks, or app Dockerfile that pins another pnpm.
  - **Progress**: Done. `corepack pnpm install --frozen-lockfile` with pnpm 10.34.6 succeeds. `pnpm typecheck` passes. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test` passes (81 tests). Railpack 0.46.1 plans Mise `pnpm = "10.34.6"` and `pnpm install --frozen-lockfile`. The same planner without this field selects pnpm 9.15.9 from lockfile version 9. `railpack build` was not run because Docker is not installed here.

### Changed

- **Changelog notes match the code they describe**: Super+E opens `$HOME/workspace` only. Reconcile maps a stopped VM to `paused` while the sandbox record exists, and maps `crashed` to `paused` only for a `paused` or `pausing` row. The hero contract chip copies the address. `startPostHog` and `proxy` leave `NEXT_PUBLIC_POSTHOG_UI_HOST` out. `human.help.code` stays a normal audit line.
  - **Reason**: Five Unreleased notes described commands, status mapping, links, PostHog config, and audit cards that the code does differently.
  - **Progress**: Done for these five notes. The rest of the doc pass is in the entries below.

- **PRODUCT.md matches the shipped desktop**: The browser is Google Chrome Stable on amd64 and Chromium on arm64. Idle pause keeps the disk and starts Chrome at `about:blank`. Takeover blocks writes, and blocks screenshot, browser, and UI reads only for a 2FA, passkey, or SSO help request. Free is open. Personal and Team are locked catalog prices. There is one desktop image, no team SSO, and the default runtime is microsandbox. The landing page has three pricing cards. The old Phase 1 and Phase 2 roadmap items are already in the app.
  - **Reason**: PRODUCT.md described an always-on Chromium desktop, a 4 vCPU machine, E2B as the only runtime, and a roadmap for desktops and MCP that the repository already ships.
  - **Progress**: Done. Compared with the desktop Dockerfile, `server/env.ts`, `e2b.toml`, `human-help.ts`, the MCP routes, and `pricing.tsx`.

- **Marketing, legal, and llms.txt match the desktop**: The default desktop is 2 CPUs, 1536 MiB of RAM, and an 8 GiB disk. Paths say `$HOME`. Idle pause keeps the disk, Chromium starts at `about:blank`, and terminal processes are gone. Takeover blocks writes. Browser and UI reads still run except during a 2FA, passkey, or SSO handoff. Paid Personal and Team plans are in the catalog and are not available to buy or cancel. The audit list hides older rows and does not delete them. Demo lines use `desktop_browser`, `desktop_file`, `desktop_shell`, `desktop_screenshot`, `human.takeover`, and `human.release`. The MCP URL is the shared `/mcp` path. Claude's connector step no longer says Kompyutah never issues a client id.
  - **Reason**: The site described a 4 vCPU, 8 GB, always-on machine, a private MCP URL, and paid plans you can cancel, and the demo named tools the server does not register.
  - **Progress**: Done. Compared with `server/env.ts`, `start-desktop.sh`, `memoryReleaseSteps`, `SETTINGS_BILLING_ENABLED`, `listRecentAuditLogs`, and the MCP tool list.

- **README matches the guest, the default runtime, and local setup**: The guest is Debian Trixie, with Google Chrome Stable on amd64 and Chromium on arm64. The architecture diagram shows microsandbox by default and E2B when `DESKTOP_RUNTIME=e2b`. `/llms.txt` is an index. The Free daily cap is off in development. `desktop_type` types text and can press Return. `desktop_file` uses the caller path. Node.js is 20.9.0 or newer, with pnpm 10.34.6. E2B variables apply only for that runtime. Guest RAM defaults to 1536 MiB. The Embed compose file listens on host ports 3000 and 5432. The template build requires `E2B_API_KEY`. `startPostHog` and `proxy` leave `NEXT_PUBLIC_POSTHOG_UI_HOST` out.
  - **Reason**: The README described Ubuntu, Chrome for Testing, an E2B-only diagram, and a local E2B command that binds the app's ports.
  - **Progress**: Done. Compared with the desktop Dockerfile, `server/lib/desktop-runtime`, `lib/plans.ts`, the MCP routes, and `infra/e2b/compose.yaml`.

- **Contributing setup names the pinned tools**: Node.js 20.9.0 or newer, pnpm 10.34.6, and Docker for PostgreSQL and the microsandbox guest image. The commands table includes `prepare`, which `pnpm install` runs to install the Husky hooks.
  - **Reason**: Next.js exits below 20.9.0, the lockfile needs pnpm 10.34.6, Docker also builds the guest image, and `package.json` has a `prepare` script the table skipped.
  - **Progress**: Done. Compared with Next.js `engines.node`, `package.json`, `mise.toml`, `compose.yaml`, and `.github/workflows/desktop-image.yml`.

- **Desktop infra docs match the runtime**: The microsandbox host port is the first free port from 20000 through 20999, stored on the desktop row. The name hash is the fallback when that row has no port. The manual check saves the image tar before `msb image load`. The URL printed by `scripts/verify-microsandbox-desktop.ts` uses the name hash. Local E2B needs `DESKTOP_RUNTIME=e2b`, `E2B_API_KEY`, `E2B_API_URL`, and `E2B_SANDBOX_URL` for guest port 3002. The Chrome profile and the workspace folders follow `$HOME`. `scripts/build-desktop-template.sh` runs from the repository root and reads the root `.env`.
  - **Reason**: The infra READMEs described a hashed VNC port, a tar load with no save step, and an E2B URL the default runtime ignores.
  - **Progress**: Done. Compared with `server/lib/desktop-runtime`, `scripts/verify-microsandbox-desktop.ts`, `scripts/build-desktop-template.sh`, and `infra/e2b/compose.yaml`.

- **Two X links in the footer**: The connect column lists `x (kompyutah)` at `https://x.com/getkompyutah`, then `x (dev)` at `https://x.com/0xkyute`.
  - **Reason**: `@getkompyutah` is the product account. `@0xkyute` stays the founder's dev account.
  - **Progress**: Done in `components/marketing/shell.tsx`. Twitter card metadata has no `site` or `creator` handle, and the site JSON-LD has no `sameAs`. README, docs, and legal pages do not link an X account.

- **Email sign-up closed, email sign-in kept**: `emailAndPassword` stays on with `disableSignUp: true` and `requireEmailVerification: false`, so an unverified email account can still `POST /api/auth/sign-in/email`. `POST /api/auth/sign-up/email`, password reset, and email verification reply 404 before Better Auth. The UI puts X on top, then an email form for existing accounts, with no sign-up or forgot-password link. Implicit account linking is off, `trustedProviders` is empty, and a local email must be verified before X attaches to the same user. No rows are deleted.
  - **Reason**: There is no mailer, so new email accounts and resets cannot be completed. The 15 existing email accounts must still be able to sign in.
  - **Progress**: Done. An X login whose email matches an unverified email account does not take over that account.

### Added

- **Official-links page and a dismissible announcement**: Marketing pages show a thin bar above the navbar: there is no $KOMP airdrop or eligibility checker, we never DM, and official links go to `/links`. The bar is the CTA cobalt (`--announce-bg` `#2b6ce6`, the aqua button's mid stop) with white text (`--announce-fg` `#ffffff`) in both paper and ink. White on that blue is 4.78:1. Dismiss writes `localStorage` and an inline script sets `data-kompyutah-announce="off"` before paint so a returning visitor does not see the bar flash. The signed-in app does not use the marketing shell, so the bar is not there. `/links` lists the same X, GitHub, and email targets as the footer, each with its handle or URL (`@getkompyutah · x.com/getkompyutah`, `@0xkyute · x.com/0xkyute`, `github.com/zzzerokyute`, `contact@kompyutah.com`), the Robinhood Chain contract `0x11582724a2ff273b156a88e349b453c6c4288ab4` with the hero copy chip, and a note that any other link, airdrop, eligibility checker, or DM is fake. The footer connect column and the hero text link go to `/links`. The contract chip copies the address. The page is on the sitemap.
  - **Reason**: Fake airdrop checkers and DMs were being sent as if they were Kompyutah.
  - **Progress**: Done.

- **Idle copy uses 20 minutes**: The FAQ and the free plan say 20 minutes, from `DESKTOP_IDLE_MINUTES` (`DESKTOP_IDLE_MS_DEFAULT` / 60_000). `DESKTOP_IDLE_MS` still defaults to `1_200_000`.
  - **Reason**: The pages said 30 minutes. The server default is 20 minutes.
  - **Progress**: Done.

- **Limit on desktops alive at once**: `start` refuses a new boot when the number of other `running`/`starting` rows has already reached `DESKTOP_MAX_RUNNING` (default 7, `0` turns the count off). A desktop whose VM is already `running` may still attach. On microsandbox, a boot is also refused when `MemAvailable` is below the VM size plus `DESKTOP_MEMORY_HEADROOM_MIB` (default 2048, `0` turns it off). The 503 `DESKTOP_AT_CAPACITY` response carries the same message to the UI and MCP. No new row is written when a boot is refused.
  - **Reason**: Sign-ups could start more than ten VMs until the host ran out of memory.
  - **Progress**: Done. Two simultaneous starts can still pass the count before one of them writes `starting`.

- **Auto-pause when a desktop is idle**: A `running` desktop with no human or agent activity for `DESKTOP_IDLE_MS` (default 20 minutes, `0` turns it off) is paused through the same pause path, with the audit entry `desktop.idle_pause` and actor `system`. An empty `last_active_at` counts as idle. This pause does not change the timestamp.
  - **Reason**: Many desktops stayed `running` for hours and held on to RAM.
  - **Progress**: Done. Runs on the same reconcile tick, after the status is aligned.

### Fixed

- **Agent activity updates `last_active_at`**: An audit entry with actor `agent` or `human` writes `desktop.last_active_at`. An entry with actor `system` does not. Every MCP tool that already writes an agent audit entry counts, including blocked ones.
  - **Reason**: `last_active_at` only moved when a person opened or changed the desktop, so agent sessions looked idle.
  - **Progress**: Done.

- **Pause frees VM RAM**: microsandbox `pause` no longer calls resident pause. A running VM is `stop`ped. A VM that is already resident-paused is resumed briefly and then stopped. The sandbox record stays, the DB status is `paused`, and resume starts the same sandbox. Reconcile also stops any resident pause left behind. E2B keeps its built-in pause.
  - **Reason**: Production pause left the VM process alive (~1 GiB per desktop).
  - **Progress**: Done. Guest memory state is not kept; the sandbox disk stays.

- **Desktop status follows the VM that actually exists**: When the Node process starts, and every `DESKTOP_RECONCILE_MS` (default 60 seconds, `0` only once at start), each `desktop` row is compared with microsandbox or E2B. A `running` VM stays `running`. A VM that stopped but whose record still exists becomes `paused`. A `crashed` or missing VM, or a `running`/`paused` row without a sandbox, becomes `error` and the VNC URL is cleared. Open it again through the existing start. Reconcile only writes `status` and `vnc_url`. It does not delete users, desktops, or snapshots, and does not change `last_active_at`.
  - **Reason**: After a host reboot, many rows stayed `running` even though their sandbox was `Crashed`, so the UI showed dead desktops.
  - **Progress**: Done. Safe to run repeatedly.

### Added

- **Changelog and agent notes in English**: `CHANGELOG.md` and the changelog section of `AGENTS.md` are English. Entry labels are **Reason** and **Progress**.
  - **Reason**: Readers outside this repository need the history in English.
  - **Progress**: Done. A search of the tree found non-English text only in those files and in the `CONTRIBUTING.md` label.

- **Billing settings off**: `SETTINGS_BILLING_ENABLED` is `false`. The settings nav omits Billing, and `/settings/billing` redirects to `/settings/account`. Desktop upgrade links and the signed-in personal pricing link no longer point at that path. MCP and snapshot limit messages drop the `/settings/billing` URL. Organization billing stays.
  - **Reason**: The billing feature is not ready, so the settings page should not offer it.
  - **Progress**: Done. Set the constant to `true` to bring the page and those links back.

- **Contract address in the hero**: A "CA" chip under the hero buttons shows `TOKEN_CONTRACT_ADDRESS`. Narrow screens truncate the middle of the address. From the `sm` breakpoint up, the chip shows the full address. The copy button and a click on the address copy that same string. The button label changes to "Copied" for two seconds.
  - **Reason**: Visitors need to see and copy the contract address without leaving the hero.
  - **Progress**: Done.

- **Dual MIT or Apache-2.0 license, plus a contributing guide**: `LICENSE-MIT` and `LICENSE-APACHE` replace the proprietary statement in the README. `CONTRIBUTING.md` records setup, the commands from `package.json`, and the pull request rules (a changelog with Reason and Progress, base branch `devel`). The README links to https://kompyutah.com and names noVNC, microsandbox, and MCP as the default desktop. `.gitignore` still ignores `.env*` and now also ignores private-key filenames.
  - **Reason**: The repository owner approved the dual license so the code can be used under MIT or Apache-2.0. The contributing guide is there so someone who clones the repo can run it.
  - **Progress**: Done. The Apache-2.0 text is copied from https://www.apache.org/licenses/LICENSE-2.0.txt. The MIT copyright is `Copyright (c) 2026 Kompyutah`, the same name and year as the site footer. `pnpm install`, `pnpm typecheck`, `pnpm lint`, and `pnpm build` passed on the earlier docs commit. The build still finished when Postgres was down, and logged `ECONNREFUSED` while seeding OAuth. `docker compose` and `pnpm dev` were not run because Docker is not installed in that environment.

- **PostHog `ui_host` when ingest goes through a proxy**: `posthog.init` sends `ui_host` so the toolbar and links open the PostHog app, not the API host. The UI host is `https://eu.posthog.com` only when the API host is exactly `https://eu.i.posthog.com`. Otherwise it is `https://us.posthog.com`, including the proxy `https://t.kompyutah.com`. `startPostHog` and `proxy` pass the PostHog key and API host, and leave `NEXT_PUBLIC_POSTHOG_UI_HOST` out. The CSP still allows the proxy origin in `script-src` and `connect-src` because the proxy also serves `/static`. The default asset host is not added when that origin is not in the map.
  - **Reason**: The deploy will set `NEXT_PUBLIC_POSTHOG_HOST=https://t.kompyutah.com`. Without `ui_host`, the toolbar points at the proxy. Without the proxy origin in the CSP, the script and the ingest request are blocked.
  - **Progress**: Done. `NEXT_PUBLIC_*` values are still inlined at build time.

- **PostHog in the client, off when the key is empty**: `posthog-js` is initialized from `instrumentation-client.ts` only when `NEXT_PUBLIC_POSTHOG_KEY` is set. The host comes from `NEXT_PUBLIC_POSTHOG_HOST`, default `https://us.i.posthog.com`. Pageviews follow the SDK default of `2026-08-30` (`history_change`). A signed-in user is identified with the Better Auth id, without an email. Sign-out, and a session that was identified and then becomes empty, calls `reset`. The `/api/desktop/vnc/` document path is not initialized. The app CSP adds the PostHog ingest and asset hosts to `connect-src` and `script-src` only when the key is set. The noVNC CSP does not change.
  - **Reason**: Product analytics should send nothing and should not loosen the CSP until the env is set. The noVNC document has its own CSP and must not load the PostHog script.
  - **Progress**: Done. `NEXT_PUBLIC_*` values are inlined at build time, so changing the key or the host needs a rebuild.

- **Handoff on `/desktop`**: While `request_human` is open, the desktop frame is accented and the handoff bar sits in the chrome, above the VNC view, without covering the screen. The banner shows the reason after URLs are stripped, the last action when there is one, and the deadline when the notice carries `expiresAt`. `Take control` uses the same toggle and then focuses the iframe. `Done, hand back` and `Can't do this` call `POST /api/desktop/help/resolve` (or the matching team route), release the viewer's takeover, and write an audit entry. A `declined` status plus an optional note comes back through `check_human_status`. For 2FA, passkey, and SSO, screenshots and browser or UI reads stop only after a person holds control. A hidden tab that has already allowed notifications shows a Notification. The tab title becomes `⏸ needs you · …` and returns when the request is finished. An `Agent resumed` toast appears when the queue is empty. Audit rows for `human.help.request`, `human.help.resolved`, and `human.help.declined` become cards. A card shows a duration when the summary contains `duration=`. `human.help.code` stays a normal tape line.
  - **Reason**: A text banner above the page did not say what the agent asked for, and releasing control was the only way to finish the help request. A person whose tab is in the background does not see that request.
  - **Progress**: Done. There is no automatic timeout on the server, so the banner hides the timeout line until `expiresAt` is set. Notification permission is requested only from the button on the banner.

### Fixed

- **Handoff banner does not cover the screen**: The handoff bar sits in the chrome, above the iframe, with one truncated reason line and one action line. The VNC screen stays full.
  - **Reason**: An absolutely positioned banner covered half of the desktop, including the passkey dialog that has to be clicked.
  - **Progress**: Done.

- **noVNC on `/desktop` may run the inline `vnc.html` script**: the `/api/desktop/vnc/<id>/` response uses its own CSP. `script-src` allows `'self'` plus the sha256 hash of the inline module script in noVNC 1.6.0-2 (Debian Trixie), so imports of `app/`, `core/`, and `vendor/` succeed. `style-src`, `img-src`, `font-src`, and `default-src` stay `'self'` (images also allow `blob:` and `data:`). `connect-src` allows `'self'` and `wss://` or `ws://` for that page's host. Same-origin CSS, icons, the Orbitron font, and the bell sound stay under `'self'`. The rest of the app CSP does not change.
  - **Reason**: Safari refused the script at `vnc.html:51` because that path's CSP was only `script-src 'self'`. noVNC never booted, so there was no websockify request.
  - **Progress**: Done.

- **noVNC on `/desktop` connects to websockify**: the `path` in the iframe URL is now absolute (`/api/desktop/vnc/<desktopId>/websockify`).
  - **Reason**: noVNC 1.6 (the Debian Trixie package) uses an empty host, then `new URL(path, location.href)`. A relative path attaches to the `vnc.html` folder, so the browser opens `/api/desktop/vnc/<id>/api/desktop/vnc/<id>/websockify`. The upgrade hook does not recognize that path. Next 16 closes the socket because the `/api` route matches, and x11vnc never sees the client. The HTTP page stays 200, so the viewer stops on the loading screen with status `running · watching`.
  - **Progress**: Done. This was not a Traefik or Cloudflare setting. An upgrade to the correct path without a session is still 401.

### Added

- **Self-hosted workflow loads `kompyutah-desktop:local` into the nightly container**: `.github/workflows/desktop-image.yml` builds the `microsandbox` target on the `kompyutah-host` runner, then runs `msb image load` in the nightly container.
  - **Reason**: The repository was private. There are no Actions minutes for a GitHub-hosted runner.
  - **Progress**: Done. The workflow file and the README section. An existing desktop has to be created again after the new image is loaded.

- **Filled cat favicon**: The app icon and the Apple touch icon use the same cat silhouette as the header logo, filled with ink so it stays readable at 16px. The eyes are cut out. The smile stays a paper line.
  - **Reason**: The thin lines of the header logo disappear when they are scaled down to a favicon.
  - **Progress**: Done.

- **noVNC through the app origin**: `/desktop` loads noVNC from `/api/desktop/vnc/<desktopId>/vnc.html`. Its WebSocket is same-origin to `/api/desktop/vnc/<desktopId>/websockify`, then piped to `127.0.0.1` on ports `20000`–`20999`. It needs a Better Auth session and must pass `authorizeDesktopStream`. E2B keeps its own URL. `MICROSANDBOX_VNC_BIND` stays `127.0.0.1`.
  - **Reason**: On Coolify, behind Traefik and a Cloudflare tunnel, a remote browser cannot open the noVNC port inside the container. Host networking and a public VNC port are not used.
  - **Progress**: Done. A `MICROSANDBOX_VNC_HOST` that is not loopback still uses a direct iframe for local development.

- **microsandbox is the default desktop**: An empty or unset `DESKTOP_RUNTIME` boots the OCI image from `infra/microsandbox/desktop` (Xvfb, Chrome CDP at `127.0.0.1:9222`, noVNC on guest port `6080`). The host publishes ports in `20000`–`20999`. `DESKTOP_RUNTIME=e2b` still selects E2B. The app still runs without `E2B_API_URL` and `E2B_API_KEY`.
  - **Reason**: The E2B stack is heavy to deploy on Coolify. The desktop, takeover, and `submit_code` have to run on a CachyOS host that only has `/dev/kvm`.
  - **Progress**: The guest image matches the E2B contract used by the MCP tools: `agent-browser`, `agent-desktop` (AT-SPI/D-Bus), `xdotool`, `scrot`, ImageMagick, `xfce4-terminal`, `pcmanfm`, `git`, `python3`, `jq`, headed Chrome at `127.0.0.1:9222`, and mise (`node@24`, `pnpm`, `bun`, `glow`, `uv`, `ripgrep`) because `desktop_shell` refuses other package managers. On Coolify, use `--device /dev/kvm --network host`, a volume at `MSB_HOME=/var/lib/microsandbox`, then `msb image load` once. One desktop uses `MICROSANDBOX_DESKTOP_MEMORY_MIB` (default 1536, plan about 2 GiB together with Chrome).

- **`DesktopRuntime` interface for the desktop**: Desktop calls go through `getDesktopRuntime()` with the E2B adapter. At this interface step the default was still `e2b` and desktop behavior stayed the same.
  - **Reason**: One runtime boundary so a later pull request can add a backend without touching the desktop and MCP routes again.
  - **Progress**: The types, parser, E2B adapter, and the move of the E2B client are done. `run` carries stdin for `submit_code`.

- **Codes through elicitation and a banner on /desktop**: When the MCP client advertises form elicitation, `request_human` for 2FA asks for the code through a form with a template message. A refusal returns the same message. `/desktop` shows a banner with the challenge kind and the host while the request is pending.
  - **Reason**: The user has to see that the desktop is waiting, and a client that supports elicitation can enter the code without copying text from the page.
  - **Progress**: Elicitation and the banner are done. Email or push notification is not done yet.

- **Hints on 2FA, captcha, and SSO pages**: Screenshot and browser navigation results add a sentence that says to call `request_human` when the URL or HTML looks like OTP, a captcha, or SSO. The MCP instructions and tool descriptions forbid guessing, resending, and signing in again. There is no automatic lock.
  - **Reason**: The agent often clicks resend or signs in again when it is stuck, and the server had no signal that `request_human` is the right step.
  - **Progress**: Advisory detection and the instruction text are done. Elicitation and the `/desktop` banner are not done yet.

- **The agent can submit a code or check help status**: `submit_code` types a 2FA code only when the stored URL and tab are still open, and only for the oldest request. `check_human_status` returns `pending`, `resolved`, or `expired` without waiting. Releasing control on `/desktop` completes a request that is still pending. The audit log writes only `code submitted`, not the code itself.
  - **Reason**: A code typed into a tab that has already changed, or a code written into a log, can hit the wrong target and leak.
  - **Progress**: Done for `submit_code`, `check_human_status`, and resolution when the human releases control. Page-detection hints and elicitation are not done yet.

- **The agent can ask a person for help**: The MCP tool `request_human` stores a help queue per desktop (`2fa`, `captcha`, `sso`, `push`, `passkey`) plus the URL and tab at request time. While a request is pending, tools that change the desktop are rejected with a wait message. The message relayed to the user comes from a server template (host, kind, `/desktop` link, and for 2FA the option to send a code).
  - **Reason**: An agent that hits 2FA, a captcha, or SSO had no clean way to ask a person to take over. Free text from the agent or the page must not reach the user, because that is a prompt-injection path.
  - **Progress**: The model, the `human_help_request` migration, the `request_human` tool, and the queue lock are done. `submit_code` and `check_human_status` do not type or change status yet.

- **Sync with the latest remote**: Fetched and fast-forward-merged `origin/devel` (commit `8151973`) into the local `devel` branch.
  - **Reason**: Bring the local tree in line with the latest commits on the remote so later work starts from that tree.
  - **Progress**: 15 commits added, no conflicts, clean work tree after the merge.

### Changed

- **Favicon follows the header cat**: `app/favicon.ico` is replaced with the `LogoMark` silhouette (16, 32, and 48). `MarkIcon` for the app icon and the Apple touch icon uses the same path.
  - **Reason**: The browser uses `app/favicon.ico` first. That file was still the old icon, so the tab did not follow the header cat even after `app/icon.tsx` changed.
  - **Progress**: Done. The shape is filled with ink so it stays readable at 16px.

- **microsandbox guest RAM stays 1536 MiB**: `MICROSANDBOX_DESKTOP_MEMORY_MIB` was not raised to 2048.
  - **Reason**: A container with `--memory=1536m --memory-swap=1536m`, Chrome on example.com, and Quickshell alive peaked at 360 MiB in the cgroup (`376967168` bytes). `OOMKilled` was false. That number is far below 1536, so the default was not raised.
  - **Progress**: Done. The default in `server/env.ts`, `.env.example`, and the README stays 1536.

- **The microsandbox desktop follows the Paper/Ink look**: The `kompyutah-desktop:local` image is built from `infra/e2b/desktop-template/e2b.Dockerfile` target `microsandbox`. The wallpaper, Quickshell, fonts, Papirus icons, and Openbox theme come from the same stage as E2B. The `infra/microsandbox/desktop` directory was removed.
  - **Reason**: A separate bookworm Dockerfile left the microsandbox desktop on plain Openbox, while E2B already had Paper/Ink. Two sources would split again.
  - **Progress**: Done. `KOMPYUTAH_GUEST=microsandbox` adds Chrome `--no-sandbox --disable-gpu`, waits for Xvfb and dbus and fails if the socket does not appear, and sets `/tmp/.X11-unix` to mode 1777. The desktop runs as the container user, root or `agent`, so the session bus and `agent-desktop` share one uid. `MISE_INSTALL_PATH` is applied by the `sh` process, not by `curl`, so `mise` lands in `/usr/local/bin/mise`. The MCP contract stays the same (CDP `127.0.0.1:9222`, `agent-browser`, `agent-desktop`, mise, VNC 5900, noVNC 6080). An existing desktop has to be created again after `msb image load`.

- **X link in the footer**: `x (twitter)` points at `https://x.com/0xkyute`.
  - **Reason**: The X account in use is `@0xkyute`, not `@kompyutah`.
  - **Progress**: Done in `components/marketing/shell.tsx`. The label stays `x (twitter)`.

- **Hero and GitHub link**: The three hero buttons sit on one row (`open your desktop`, `watch it work`, `install mcp`). `install mcp` points at `/docs`. The caption under the buttons is one line. The footer and the GitHub icon on pricing use `https://github.com/zzzerokyute` through `GITHUB_URL`.
  - **Reason**: The caption under each button was wider than the button, so two sentences stuck together into one broken line. The "one mcp endpoint" line floated under that. The GitHub link still pointed at the username `zzzerokyute`.
  - **Progress**: Done in `components/marketing/hero.tsx`, `components/marketing/shell.tsx`, `components/marketing/pricing.tsx`, and `lib/github-url.ts`.

- **Take control moves to the bottom bar, and the default is watch-only**: Every desktop viewer, including the owner, now starts in `Watching` with VNC `view_only=true` and an overlay that locks input. `Take control` on the bottom pill bar opens user input and pauses agent mutations at the same time.
  - **Reason**: The old `take over` button in the top bar only locked the agent. It did not lock or unlock the user's input on the desktop, and the control sits more naturally under the desktop screen.
  - **Progress**: New `DesktopControlBar` component, server lock and unlock of `readOnly` (`service.ts`, `index.ts`, `desktop.server.ts`), and the `DesktopConsole` integration are done and passed typecheck and lint.

- **Settings buttons no longer blend into the paper**: The section list sits on a white surface. The bar that holds the save button uses chrome, not the same wash as the page.
  - **Reason**: The shadcn footer `bg-muted/50` and the transparent nav fell through to `--bg-paper`. The buttons looked missing.
  - **Progress**: `/settings` skin only. The form was not changed.

- **The runtime notice can be closed**: The "Desktop runtime is not configured" banner has a close button. The closed state lasts until the tab is closed.
  - **Reason**: That notice blocks the desktop when the runtime is not installed yet.
  - **Progress**: The `/desktop` banner only. The message text did not change.

- **Phones enter settings through the list**: The settings item in the profile menu opens the section list first, not the account form. The settings link in the desktop header still goes to the account.
  - **Reason**: On a phone the account form hides the other sections. A person needs to see you and workspace before going in.
  - **Progress**: Query `menu=1` from the phone menu. The desktop layout did not change.

- **One settings door per screen width**: On `/desktop`, desktop width keeps the `settings` link in the header. Phones have no gear. `settings` is in the profile menu. `teams` is gone from the header (the org is already in settings). Sign out sits at the bottom of the profile menu, on desktop and on phones.
  - **Reason**: The same label in the header and the menu made two doors. A gear plus a profile on a phone doubled that again. Teams was only another path to settings.
  - **Progress**: The `/desktop` header and the menu rows in the switcher. The settings and org pages were not changed.

- **One settings door**: The header stays the settings door. The profile and workspace menu no longer has a second settings link. On a phone, the section list replaces the form. It does not stack under the header.
  - **Reason**: Two settings buttons in the header pointed two ways. A section menu stuck above the form stacked the phone layout.
  - **Progress**: The `/desktop` and `/settings` headers, plus the settings nav at a narrow width. The form was not rebuilt.

- **Settings is a desk, not a brochure**: The marketing grid is removed from `/settings`. Vertical nav (you / workspace), a form column at `max-w-2xl`, section titles back to 14px ink, cards without a window shadow.
  - **Reason**: Wrapping horizontal tabs, 11px mono titles, and a form stretched to `max-w-7xl` over the grid made settings look wrong. The window belongs to the desktop, not to the account form.
  - **Progress**: `/settings` skin only. The form, plugins, and `/organization` were not rebuilt.

- **README matches the current code**: Pages, plans, the desktop and billing API, SSE, and the requirement that Postgres is up. `docker-compose` is named when the Compose plugin is missing.
  - **Reason**: The README had stopped at the first sketch. Setup fails quietly when the database is down (`Failed to get session`).
  - **Progress**: `README.md` only. The E2B infra keeps its own README.

- **Settings menu follows the desktop**: Pill tabs are replaced with text, the same as the desktop nav. The header and page width follow `max-w-7xl`. Settings cards become paper windows, and section titles are small mono.
  - **Reason**: Settings still looked like shadcn components on a grid, while the desktop was already text and windows.
  - **Progress**: Nav and skin of `/settings`. The form inside was not rebuilt piece by piece. The organization menu was not touched yet.

- **The rail fits one screen**: Audit shows only the last 3 lines. Checkpoints show only the latest, plus the save form. Machine and `mcp.json` are folded, and their summaries stay readable. There is no scrollbar inside the sheet.
  - **Reason**: A slider in the rail made the desktop feel narrow. NN/g and Carbon say not to hide what is being watched, and to fold what is secondary. Tabs hid the titles instead.
  - **Progress**: Visual rail on `/desktop`. The data did not change. Opening "earlier" still lengthens the page. It is not an inner slider.

- **The rail sits on one sheet**: The right-hand notes are wrapped in one `os-window`, so the paper grid does not cut through the text. `mcp.json` is a well inside the sheet, not a second window.
  - **Reason**: The page background is a grid. Plain text on the lines looked wrong. Four windows also looked wrong. One surface that covers the grid is enough.
  - **Progress**: Visual rail on `/desktop`.

- **The rail follows the docs pattern, not the landing hero**: Notes (audit, checkpoint, machine) are one column with a thin rule. The only framed piece is `mcp.json`, the same as a snippet on the landing page. The tape line is continuous, not broken per row.
  - **Reason**: Docs references (Ollama, DigitalOcean, CircleCI) put copy on the code object, and their rail is only text. Four equal headings still looked wrong after the boxes were removed. Granola and a docs card grid were rejected.
  - **Progress**: Visual rail on `/desktop`. The data did not change.

- **The desktop rail is not a stack of windows**: Audit, checkpoint, machine, and mcp sit on the paper. The only framed piece is the screen. The tape shows the time on the left and the action on the right. `human.human.takeover` becomes `human.takeover`.
  - **Reason**: Four `os-window` frames weighed the same as the desktop, so simple information looked like four applications.
  - **Progress**: Visual rail on `/desktop` only. The data did not change.

- **Desktop dashboard cleaned up**: The screen titlebar has only the lights, the address, the status, and take over. Pause, refresh, pop out, and terminate move to the bar under it. Terminate sits on the right. The machine rail is a row, not a loose list.
  - **Reason**: The window chrome stacked six buttons, so the screen was not the first thing read. The lock status duplicated the header.
  - **Progress**: Visual `/desktop` only. Logic and the API did not change. Not checked in a browser yet.

- **Product header on one line**: Desktop, settings, and org use the same bar as the landing page (`h-9`, blur, text). The org switcher shrinks so it fits. Plan, teams, and settings do not pile up into icons.
  - **Reason**: A 36px bar was covered by a 32px org logo, a pill, and five heavy controls. It looked cramped.
  - **Progress**: Done on desktop, settings, and org. The landing page was not changed.

- **Product header tightened**: Height goes from `h-9` to `h-11`. The paper background goes from `/85` plus blur to `/95` without backdrop-blur, and `shadow-sm` is added under the bar. The logo goes from `tracking-tight` to `tracking-tighter`.
  - **Reason**: A 36px bar was too short for touch controls, the glass blur had no purpose, and the sticky bar had no depth under it. Taller, more solid, with an offset and blur shadow.
  - **Progress**: Done in `components/product-header.tsx`, used by desktop, settings, and org.

- **Terminate modal uses the os-window skin**: The shadcn `AlertDialog` (bg-red-500, text-muted-foreground, destructive variant) is replaced with a custom dialog that uses `os-window`, `--fg-ink`, `--fg-muted`, `--accent-crimson`, and a `paperPill` button. The overlay is bg-black/20 plus backdrop-blur, close is outside the box, and the confirm input uses a crimson border.
  - **Reason**: The terminate modal looked like a generic shadcn component (standard red, gray, no window frame), not part of the Kompyutah design (paper, cobalt, crimson, os-window chrome).
  - **Progress**: Done in `components/desktop/desktop-console.tsx`. Removed the unused `AlertDialog` and `AlertTriangle` imports.

- **Account menu follows the paper, not the shadcn popover**: Paper and ink tokens are set on `html[data-ink]` so menus and dialogs portaled to `body` do not fall back to the shadcn palette. The panel is a paper window (`os-window`), settings is a cobalt link, and create organization is one row with a plus circle. It is not 11px mono type laid over the avatar row.
  - **Reason**: The dropdown mounts outside `data-marketing`, so `--fg-ink` and `.os-window` did not apply. The result was shadcn white and gray on top of the paper.
  - **Progress**: `marketing.css`, `theme-provider.tsx` (`data-ink` on `<html>`), `organization-switcher.tsx`. Refresh once if the menu is still the old color.

- **next-themes script warning**: On the client, the `next-themes` anti-flash tag is given `type="application/json"` so React 19 does not treat it as a script that must run. On the server it stays a normal script.
  - **Reason**: Next 16 and React 19 always log an error in `ThemeProvider` because `next-themes` 0.4.6 renders a `<script>` inside a component. The theme still works. The log is noise.
  - **Progress**: `components/theme-provider.tsx`. The dev overlay after refresh was not checked yet.

- **Ink toggle in the product**: The same sun and moon button as the landing page is placed in the desktop and settings headers. `data-ink` is set only after mount, so SSR does not mismatch.
  - **Reason**: Hydration error on `/desktop` (`data-ink` was `paper` on the server and `ink` on the client), and the light and dark toggle was missing from the product chrome.
  - **Progress**: Done on desktop, settings, and org. The landing page still uses its own local toggle.

- **Desktop and settings follow the landing system**: `/desktop`, settings, and org use the `data-marketing` canvas (paper, `os-window`, titlebar, `btn-aqua` / `btn-paper`, the same tokens). They do not use a separate dark machine palette.
  - **Reason**: The product UI had drifted from the landing page. It had its own hex values, a black window, and pills that were not the system.
  - **Progress**: Desktop chrome and the settings, org, and auth shells are aligned. The contents of the Better Auth components were not rebuilt one by one. shadcn tokens inside the canvas follow paper and cobalt. The landing page was not changed.

- **Landing page spacing**: Tightened spacing across Hero, Sandbox, Storyboard, Workflows, Pricing, and FAQ.
  - **Reason**: A landing-page review found spacing issues. The Sandbox top was cramped, Storyboard rows were too airy, Workflow cards were cramped, the FAQ opened its first item by default, the Pricing call to action was too small on a phone, and the Hero tagline sat against the buttons.
  - **Progress**: `sandbox.tsx` `pt-2` to `pt-6`, `storyboard.tsx` `space-y-16 lg:space-y-24` to `space-y-12 lg:space-y-16`, `workflows-grid.tsx` `gap-4` to `gap-6`, `faq.tsx` default `openIndex` from 0 to null, `pricing.tsx` call to action `px-6 py-2 text-sm` to `px-8 py-2.5 text-base`, `hero.tsx` tagline `mt-4` to `mt-8`.
