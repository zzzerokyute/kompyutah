# Horizontal parts

Kompyutah grows by adding desktop hosts. The Next.js process stays one deployable and runs as replicas. Auth, billing, marketing, and MCP stay in that process.

## What changes

A second copy of today's process is wrong for three reasons, and only those reasons.

- `server/lib/desktop-events.ts` keeps an `EventEmitter` on `globalThis`. A server-sent event listener on one replica never sees a publish from another.
- `instrumentation.ts` installs the VNC upgrade hook on the Next.js HTTP server. `server/lib/desktop-vnc/upgrade-handler.ts` dials `MICROSANDBOX_VNC_HOST` (default `127.0.0.1`) and stores the last input time in a process-local `Map`.
- `instrumentation.ts` also starts `startDesktopMaintenance()`. That interval runs reconcile and idle pause inside every replica that boots.

Desktop admission is already a host limit. `admitRunningDesktop` in `server/lib/desktop-lifecycle.ts` refuses a start when other live desktops reach `DESKTOP_MAX_RUNNING` (default 7 in `server/env.ts`) or when host `MemAvailable` is short. A larger Node.js process does not raise that cap. The guest is 2 vCPU and 1536 MiB. The machine that runs the guest is the thing you add.

The premise "every route becomes its own service, or the only scale path is a bigger server" fails that check. Auth, billing, and MCP HTTP already talk to Postgres and hold no guest memory. Cutting them apart adds hops and does not admit an 8th desktop.

### Parts

| Part | Role | How it scales |
| --- | --- | --- |
| control | Today's Next.js app and the Elysia app in `server/index.ts`. UI, auth, billing, desktop HTTP, and MCP stay here. | More replicas. No VNC socket and no maintenance interval. |
| realtime | Server-sent events for `/api/desktop/events` and the VNC websocket. | More replicas, by open connections. Any replica can dial the host that owns the desktop. |
| scheduler | Placement and idle pause. One worker holds a Postgres advisory lock. The others wait. | More replicas are safe. Only the lock holder ticks. |
| host-agent | One process per machine. It runs microsandbox, or a fake runtime when `/dev/kvm` is missing. | One more machine is one more agent. The control replica count stays put. |

`pnpm-workspace.yaml` has `packages: []` today. These PRs fill that list. One repository, one lockfile.

Shared packages:

- `packages/domain` holds the phase rules, admission, and the types below. No framework imports.
- `packages/contracts` parses NATS payloads at the edge.
- `packages/db` appears when a second process needs Drizzle. That process is the scheduler. The host-agent speaks NATS and the runtime.

### Data shape

A desktop has one phase. The row is the shared record. Updates are compare-and-set.

```ts
type DesktopPhase =
  | "stopped"
  | "starting"
  | "running"
  | "pausing"
  | "paused"
  | "error"

type HostRecord = {
  id: string
  agentUrl: string
  vncHost: string
  maxRunning: number
  lastSeenAt: Date
}

type Placement = {
  desktopId: string
  userId: string
  hostId: string | null
  sandboxId: string | null
  phase: DesktopPhase
  vncPort: number | null
}

type DesktopCommand = {
  commandId: string
  desktopId: string
  action: "ensure-running" | "ensure-paused" | "ensure-stopped" | "capture-snapshot"
  snapshotId?: string
}

type HostCapacity = {
  hostId: string
  maxRunning: number
  running: number
  memAvailableMib: number | null
  vmMemoryMib: number
  seenAt: string
}
```

`startClaimIsOpen` already treats a `starting` row older than 60 seconds as claimable. Keep that rule. A command reads the row, compares it to the action, and applies only the difference. Running the same `commandId` twice leaves one sandbox.

The scheduler chooses the host and writes `host_id`, `sandbox_id`, `vnc_port`, and the phase. The host-agent returns the observed sandbox.

### NATS

Each actor publishes its own subject. Nothing in this plan writes a shared capacity document.

| Subject | Style | Who publishes | Who receives |
| --- | --- | --- | --- |
| `cmd.host.{hostId}` | JetStream, durable consumer on that host | scheduler | that host's agent |
| `rpc.host.{hostId}` | core request-reply | control, for an MCP tool that needs a result now | that host's agent |
| `fact.desktop.{desktopId}` | core pub/sub | scheduler and control | every realtime replica |
| `fact.host.{hostId}.capacity` | core pub/sub | that host's agent | scheduler |

`desktop_click` and `desktop_shell` use request-reply. When the host is silent, the tool returns the current 502 path.

Start, pause, stop, and snapshot use JetStream. The handler is idempotent. A crash mid-start leaves `starting`. The next command, or the scheduler tick after `DESKTOP_TRANSITION_GRACE_MS`, reads the row and finishes or reverts it. The existing grace helpers stay the crash rule.

Server-sent events keep today's sync payload, then follow `fact.desktop.{desktopId}`. A missed fact is repaired by the sync read, not by a durable stream.

### Other infrastructure

Postgres stays the only system of record. Users, sessions, desktops, audit rows, help requests, snapshots, and hosts share that one database. A start writes the row and boots the guest through the scheduler, so those two steps stay one place's job.

RustFS is the S3 API for snapshot bytes. The bucket is `snapshots`. The object key is the snapshot id. `desktop_snapshot` keeps the metadata it already keeps. The guest root disk stays on the host that ran it. A paused desktop resumes on that same host. Copying a root disk to a different host is not part of this plan.

Vault supplies secrets at process start. Production uses HCP Vault. Local compose runs Vault in dev mode. The loader parses the result into the object `server/env.ts` already builds. Domain functions keep taking that object. If `VAULT_ADDR` is unset, the process reads `.env`, so UI work can skip Vault.

Redis stays out. `recordVncClientInput` already updates `last_active_at` at most once a minute (`VNC_INPUT_MIN_INTERVAL_MS`). MCP quotas already live in Postgres. Two replicas can write that timestamp twice in one minute. Both writes set the same column. Redis joins later only if a key is written more than once a second per desktop, or a counter cannot be a Postgres row. NATS already carries facts.

### Local development

Engineers and agents use mise.

- `mise run infra` starts Postgres 17, NATS, RustFS, and Vault dev. Health checks must pass.
- `mise run dev` starts control, realtime, scheduler, and the host-agent in fake mode.
- `mise run dev:kvm` starts the host-agent on microsandbox. It refuses to start when `/dev/kvm` is missing.

Fake mode implements the same RPC. It records commands, returns a stable sandbox id for the same desktop, and returns fixed tool output. A machine without KVM can sign in, call MCP, and drive desktop HTTP. The E2B compose file under `infra/e2b/` stays the optional production runtime. It is not the local default.

### PRs in landing order

| Id | Change | Depends on | Review before merge |
| --- | --- | --- | --- |
| P1 | Domain types and pure functions | none | no |
| P3 | Local infra and mise tasks | none | no |
| P2 | Host row and `desktop.host_id` | P1 | no |
| P4 | NATS contracts and a round trip | P1, P3 | no |
| P5 | Host-agent, and control calls it for guest I/O | P2, P4 | yes |
| P6 | Scheduler takes maintenance out of Next.js | P5 | yes |
| P7 | Realtime takes SSE and VNC out of Next.js | P5 | yes |
| P8 | Two hosts admit eight desktops | P6 | yes |
| P10 | Snapshot bytes in RustFS | P3, P5 | yes |
| P9 | Processes read Vault at boot | P3, P5, P6, P7 | yes |

P1 and P3 branch from `devel` and do not wait on each other. P6 and P7 both wait on P5 and do not wait on each other. P10 waits on P5 and P3. It does not wait on P6 or P7. P8 waits on P6. P9 waits until control, realtime, and the scheduler all exist.

```text
devel
 ├─ P1 domain ── P2 placement ──┐
 └─ P3 infra ─── P4 contracts ──┴─ P5 host-agent ┬─ P6 scheduler ─ P8 two hosts
                                                 ├─ P7 realtime ── P9 vault
                                                 └─ P10 snapshots
```

P9 also needs P3. The diagram omits that edge because P5 already requires P4, and P4 requires P3.

## P1 domain types

- [ ] Depends on nothing. Branch from `devel`.
- [ ] Files this pull may touch: `packages/domain/**`, `pnpm-workspace.yaml`, `package.json`, `server/lib/desktop-lifecycle.ts`, and tests that import those functions. It may not add a process, a migration, or a compose service.
- [ ] The one change: move the pure helpers in `server/lib/desktop-lifecycle.ts` into `packages/domain`, and add `DesktopPhase`, `HostRecord`, `Placement`, `DesktopCommand`, and `HostCapacity`. `server/lib/desktop-lifecycle.ts` re-exports them so current callers stay put.
- [ ] Result you see: typecheck passes, and the admission and idle helpers behave as they do on `devel`.

### Verification

- [ ] Unit. The current desktop-lifecycle tests pass against the package. A command type with an unknown `action` fails the parser test. That parser lands in P4. P1 only checks the pure helpers and that a `Placement` cannot set `phase` to a string outside `DesktopPhase`.
- [ ] Live. Run `mise exec -- pnpm dev`. `GET /` returns 200. The sign-in page still renders. No guest is required.
- [ ] Perf. On `devel`, time `mise exec -- pnpm exec tsc --noEmit --incremental false`. Run the same command here. Fail if this branch is more than 25 percent slower.

## P3 local infra

- [ ] Depends on nothing. Branch from `devel`.
- [ ] Files this pull may touch: `compose.yaml`, `mise.toml`, `.env.example`, `README.md` quick start. It may not import NATS, RustFS, or Vault from `server/`.
- [ ] The one change: add NATS, RustFS, and Vault dev next to the existing Postgres 17 service, with health checks. Add `mise run infra`. The app still uses only `DATABASE_URL`.
- [ ] Result you see: `mise run infra` brings all four up. `pnpm dev` still signs in against Postgres. Vault is not required for that.

### Verification

- [ ] Unit. A compose config test, or `docker compose config`, names the four services and their health checks. No application test changes.
- [ ] Live. `mise run infra`, then `pg_isready` against `localhost:5432`, a NATS connection on the published client port, a RustFS health request, and a Vault health request all succeed. `mise exec -- pnpm dev` still serves `GET /`.
- [ ] Perf. On `devel`, time `docker compose up -d` until Postgres is healthy. Record that baseline. Fail here if any of the four services is still unhealthy 60 seconds after `mise run infra`.

## P2 placement row

- [ ] Depends on P1.
- [ ] Files this pull may touch: `server/db/app-schema.ts`, a new migration under `server/db/migrations/`, `server/routes/desktop/service.ts` only where a start writes `host_id`. It may not call NATS.
- [ ] The one change: add a `host` table and `desktop.host_id`. Migration backfills one local host (`127.0.0.1`) onto every existing desktop row. Admission still uses `DESKTOP_MAX_RUNNING` and local memory. The scheduler does not exist yet.
- [ ] Result you see: after migrate, every desktop row has a host id. A start on one machine still boots the same way.

### Verification

- [ ] Unit. Backfill assigns the local host. A second migrate does not insert a second host row. Compare-and-set from `stopped` to `starting` wins once when two callers race. The loser sees zero updated rows.
- [ ] Live. Migrate a database that already has a desktop row. `SELECT count(*) FROM desktop WHERE host_id IS NULL` returns 0. Start and pause still work on a host that has `/dev/kvm`. On a machine without it, the live check is the SQL result plus the existing desktop HTTP tests. Say which one ran.
- [ ] Perf. On `devel`, time `pnpm db:migrate` against a local database that already has the current migrations. Fail if the new migration takes more than 5 seconds on that same database.

## P4 contracts

- [ ] Depends on P1 and P3.
- [ ] Files this pull may touch: `packages/contracts/**`, `pnpm-workspace.yaml`, one test that uses the local NATS from P3. It may not publish from the Next.js process yet.
- [ ] The one change: encode the four subject patterns and parse `DesktopCommand` and `HostCapacity` at the boundary. Invalid payloads throw. The package does not import Elysia, Next, or Drizzle.
- [ ] Result you see: a test publishes one `fact.host.{hostId}.capacity` and reads it back on a second connection.

### Verification

- [ ] Unit. A payload missing `commandId` is rejected. A valid command round-trips through the parser.
- [ ] Live. With `mise run infra`, the test publishes and receives one capacity fact. The Next.js process still has no NATS import. Confirm with a search for the NATS client package under `server/` and `app/`.
- [ ] Perf. Trunk has no bus, so the baseline is an in-process function call with no network. Record that. Fail if the local NATS publish-and-receive p50 over 20 samples is over 100 milliseconds.

## P5 host-agent

- [ ] Depends on P2 and P4.
- [ ] Files this pull may touch: `apps/host-agent/**`, `packages/contracts/**` only if a field is missing, `server/lib/desktop-runtime/**`, `mise.toml` (`dev` and `dev:kvm`). It may not move the maintenance interval.
- [ ] The one change: add the host-agent. Fake mode is the default. `dev:kvm` uses microsandbox. Control stops calling microsandbox in-process for guest I/O and uses `rpc.host.{hostId}` instead. Delete the in-process call path in the same pull. The agent does not open Postgres. The scheduler does not exist yet, so control still writes the desktop row after the RPC returns, on the single local host from P2.
- [ ] Result you see: `mise run dev` serves the app, and `desktop_status` returns the fake agent's state. `mise run dev:kvm` still reaches a real guest when `/dev/kvm` exists.

### Verification

- [ ] Unit. Two `ensure-running` commands for one desktop return the same sandbox id in fake mode. A second `ensure-paused` leaves the fake guest paused.
- [ ] Live. `mise run dev`. Sign in, open `/desktop`, and call MCP `desktop_status`. The fake agent log shows one RPC. On a KVM host, `mise run dev:kvm` and start a desktop. The VNC frame still connects to the local guest. This pull still uses the in-process VNC hook. Say which machine you used.
- [ ] Perf. On `devel`, time an in-process runtime `observe` or the closest existing unit that calls it. Record that baseline. Fail if fake `desktop_status` RPC p50 over 20 samples is over 50 milliseconds.

This pull changes start, pause, and MCP tool execution. Wait for operator review before merge.

## P6 scheduler

- [ ] Depends on P5.
- [ ] Files this pull may touch: `apps/scheduler/**`, `packages/db/**` (move Drizzle here and point control at it), `server/lib/desktop-maintenance.ts`, `instrumentation.ts`, `server/routes/desktop/service.ts` for the idle and reconcile entry points.
- [ ] The one change: move reconcile and idle pause into the scheduler. The lock holder is the only ticker. Remove `startDesktopMaintenance()` from `instrumentation.ts` in the same pull. Placement still targets the single local host until P8. The scheduler publishes `ensure-paused` and `ensure-running` on `cmd.host.{hostId}`. It writes the row. The agent does not.
- [ ] Result you see: the Next.js process no longer logs a maintenance tick. An idle desktop still pauses.

### Verification

- [ ] Unit. Two scheduler loops and one idle desktop produce one pause command. A lock holder crash releases the advisory lock, and the other loop takes the next tick.
- [ ] Live. Run two scheduler processes and one control process. Set a short `DESKTOP_IDLE_MS` on a fake desktop. Exactly one pause is recorded. `rg startDesktopMaintenance instrumentation.ts` finds nothing.
- [ ] Perf. On `devel`, one in-process interval pauses one idle desktop once per window. That count is the baseline (1). Fail if this pull records any number other than 1 pause for that desktop in one idle window.

This pull changes idle pause. Wait for operator review before merge.

## P7 realtime

- [ ] Depends on P5. It does not depend on P6.
- [ ] Files this pull may touch: `apps/realtime/**`, `server/lib/desktop-events.ts`, `server/lib/desktop-vnc/**`, `instrumentation.ts`, the desktop events route under `server/routes/desktop/`.
- [ ] The one change: SSE and the VNC websocket move to the realtime process. Control publishes `fact.desktop.{desktopId}` instead of `emitDesktopEvent`. Delete the `EventEmitter` bus and `installVncUpgradeHook()` in the same pull. The gateway reads `host_id` and `vnc_port` and dials that host. It does not dial `127.0.0.1` unless the row says that host.
- [ ] Result you see: a fact published in control appears on a server-sent event held by a different process. The browser VNC frame still shows the guest, through the gateway.

### Verification

- [ ] Unit. A subscriber on a second connection receives a published fact. An upgrade whose desktop row points at host A is not dialed on host B.
- [ ] Live. Open `/desktop` in a browser. Take over, type, and release. The audit list updates without a refresh. The VNC frame paints. Confirm the frame's websocket is the realtime process, not the Next.js port. On a machine without KVM, the fake agent must still complete the websocket handshake and then close or send the canned frame. Say which one you ran.
- [ ] Perf. On `devel`, time an in-process `emitDesktopEvent` plus one listener over 20 samples and record it. Fail if local NATS delivery p50 from publish to the SSE write is over 100 milliseconds.

This pull changes watch, takeover, and the live audit list. Wait for operator review before merge.

## P8 two hosts

- [ ] Depends on P6.
- [ ] Files this pull may touch: `apps/scheduler/**` placement, `packages/domain` admission if the cap must come from `HostCapacity` instead of only `DESKTOP_MAX_RUNNING`. It may not add a new datastore.
- [ ] The one change: the scheduler places a desktop on a host whose capacity fact still has a free slot. `admitRunningDesktop` inputs come from that host's fact. Two fake agents with `maxRunning` 7 accept 8 desktops. The control process count stays 1.
- [ ] Result you see: the 8th start is accepted, and the second host-agent log shows it. A 15th start is refused.

### Verification

- [ ] Unit. Placement picks the host with a free slot. A stale capacity fact older than the heartbeat window is not a candidate. Two starts for one user still yield one desktop. The unique `desktop.user_id` constraint stays.
- [ ] Live. `mise run dev` with two fake host-agents. Start desktops until the first host reports 7 running. The next start is `running` on the second host. Stop one agent. Further starts do not land on the dead host.
- [ ] Perf. The trunk baseline is `DESKTOP_MAX_RUNNING` 7. The probe is the count of accepted running desktops and the control replica count. Fail if the 8th start is refused while the second host has a free slot. Fail if admitting the 8th required a second control replica.

This pull changes who gets a desktop when the first host is full. Wait for operator review before merge.

## P10 snapshot bytes

- [ ] Depends on P3 and P5. It does not depend on P6, P7, or P8.
- [ ] Files this pull may touch: `apps/host-agent/**` upload path, `server/routes/desktop` snapshot handlers, `packages/contracts` if `capture-snapshot` needs the bucket key. It may not move the guest root disk.
- [ ] The one change: a ready snapshot has one object in the `snapshots` bucket, keyed by snapshot id. The row in `desktop_snapshot` stays the metadata. A second capture with the same id overwrites that object and leaves one row. If the runtime does not return a file, this pull stops after the bucket client and a fixture upload, and it says the guest export is unproven.
- [ ] Result you see: create a snapshot, see the object, delete the snapshot, and see the object gone. Restore still uses the runtime snapshot id when the runtime has one.

### Verification

- [ ] Unit. Two puts of the same snapshot id leave one object. A failed put leaves the previous row in place.
- [ ] Live. `mise run infra`. Upload the fixture. `GET` the object back and compare bytes. On a KVM host, save a desktop snapshot from `/desktop` and confirm an object whose key is that snapshot id. If the runtime cannot export a file, record that and do not claim the guest path.
- [ ] Perf. Trunk stores no snapshot object. Baseline is the metadata insert only. Fail if an 8 MiB put to local RustFS takes more than 2 seconds, or if the second put creates a second object.

This pull changes checkpoints. Wait for operator review before merge.

## P9 vault boot

- [ ] Depends on P3, P5, P6, and P7.
- [ ] Files this pull may touch: a small loader next to `server/env.ts`, the boot path of control, realtime, scheduler, and host-agent, `mise.toml`, `.env.example`. It may not call Vault from a request handler.
- [ ] The one change: each process loads secrets once at start. `VAULT_ADDR` set means read Vault, then parse with the existing env checker. `VAULT_ADDR` unset means read `.env` as today. Domain functions do not import the loader.
- [ ] Result you see: `mise run dev` works with Vault up, and `pnpm dev` with only `.env` still serves `GET /`.

### Verification

- [ ] Unit. A missing required key fails boot in both modes. A present key matches what `server/env.ts` accepts on `devel`.
- [ ] Live. Boot with Vault dev and with `.env` only. Sign-in works in both. Kill Vault after boot. An already running process keeps serving. A new process with `VAULT_ADDR` set fails closed.
- [ ] Perf. On `devel`, time process start until the HTTP port accepts a connection, using `.env`. Fail if the Vault boot path is more than 500 milliseconds slower than that baseline.

This pull changes how a process starts. Wait for operator review before merge.

## What stays unproven

- Two physical KVM hosts. P8 proves placement with fake agents.
- Moving a guest root disk onto a different host after the original host is gone. Paused desktops stay on the host that holds the disk.
- HCP Vault high availability, and secret rotation after boot.
- A multi-node NATS cluster. Local proof is one NATS server.
- Guest snapshot export when microsandbox or E2B does not return a file. P10 says so in that case.
- Redis. It is not in this plan. The condition that would add it is written above.
