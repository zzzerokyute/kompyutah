<div align="center">

<img src="apps/web/public/art/readme-banner.png" alt="Kompyutah, a persistent cloud desktop for your AI agent" width="100%" />

![License: MIT OR Apache-2.0](https://img.shields.io/badge/License-MIT_OR_Apache--2.0-blue?style=flat-square)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=flat-square)
![React 19](https://img.shields.io/badge/React-19-149ECA?style=flat-square)
![Elysia v2](https://img.shields.io/badge/Elysia-v2-3B82F6?style=flat-square)
![Better Auth 1.7](https://img.shields.io/badge/Better_Auth-1.7-111827?style=flat-square)
![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square)
![E2B Firecracker](https://img.shields.io/badge/E2B-Firecracker-F97316?style=flat-square)

# Kompyutah

<p>
  <b>A persistent cloud desktop for your AI agent.</b> The browser watches and takes over a Linux GUI through noVNC. Agents drive that desktop through one authenticated MCP endpoint. The default runtime is microsandbox. <code>DESKTOP_RUNTIME=e2b</code> boots the same guest on E2B Firecracker.
</p>

<p>
  <b>CA: 0x11582724a2ff273b156a88e349b453c6c4288ab4</b>
</p>

<p>
  <a href="https://kompyutah.com">kompyutah.com</a> ·
  <a href="#overview">Overview</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#app-surfaces">App</a> ·
  <a href="#plans">Plans</a> ·
  <a href="#http-api">API</a> ·
  <a href="#mcp-tools">MCP Tools</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#desktop-infrastructure-e2b">Desktop Infra</a> ·
  <a href="#scripts--tooling">Scripts</a>
</p>

</div>

---

## Overview

Running computer-use agents on a personal laptop exposes local files and fights over the cursor; running them in stateless sandboxes forces re-authentication on every task. Kompyutah gives each user a dedicated, persistent Linux GUI desktop that stays signed in across pauses and connects to any MCP client without a local daemon.

- **Persistent Linux GUI Desktop**: Dedicated Debian Trixie virtual machine with a Linux desktop, a terminal, and a headed Chrome or Chromium browser. Files live under `$HOME` (`/home/agent` on the E2B image, `/root` on the microsandbox image). Idle pause stops the microsandbox VM and keeps the sandbox disk. Guest memory is not kept, so open tabs and processes are gone on resume. That is expected.
- **Single Authenticated MCP Endpoint (`/mcp`)**: OAuth-protected via `@better-auth/mcp`, exposing browser, native UI, coordinate GUI, shell, file, snapshot, and human-help tools. `/api/mcp` still answers as an alias.
- **Live Browser VNC & Human Takeover (`/desktop`)**: Real-time `noVNC` stream with an active takeover lock that pauses incoming MCP mutations while a human steps in for 2FA, SSO, or CAPTCHAs, while recording an audit trail.
- **Auth, Organizations & Billing**: Better Auth with X sign-in, email code, and email link, backed by PostgreSQL 17 + Drizzle ORM, plus plans (`Free`, `Personal`, and `Team`) paid through a private payment service. Email code and email link create an account on first use. Password sign-up is disabled.
- **Team watch & handoff**: Org members can watch a shared desktop. Takeover handoff is a Team-plan control. Owners can mark a desktop private.
- **Checkpoints & live audit**: Save, restore, and delete VM snapshots. `/desktop` follows desktop state, audit, and snapshots over SSE.

## Architecture

```mermaid
flowchart LR
  Client["Browser / MCP Client"] --> Web["Next.js 16 + Elysia v2"]
  Web --> Auth["/api/auth"]
  Web --> MCP["/mcp and /api/mcp"]
  Web --> Desk["/api/desktop"]
  Web --> Bill["/api/billing"]
  Web --> DB["PostgreSQL 17 (Drizzle ORM)"]
  Browser["Browser console"] --> RT["realtime :3001 SSE and VNC"]
  Desk --> NATS["NATS"]
  Sched["scheduler"] --> NATS
  NATS --> Agent["host-agent"]
  Agent --> MSB["microsandbox (default)"]
  Agent --> E2B["E2B Embed when DESKTOP_RUNTIME=e2b"]
  MSB --> VM["Desktop guest (Xvfb, noVNC :6080, Chrome CDP :9222, AT-SPI)"]
  E2B --> VM
```

### Repository Layout

```text
apps/web/       Next.js app: app/, components/, server/, lib/, public/
apps/host-agent, apps/scheduler, apps/realtime
packages/       Shared domain rules, NATS contracts, and the Postgres client
infra/e2b/      Pinned E2B Embed Compose stack and kompyutah-desktop Dockerfile/runtime scripts
infra/microsandbox/  Load guide for the microsandbox target of the E2B desktop image
scripts/        Template build (build-desktop-template.sh) and E2B Embed sync (fetch-e2b-embed.sh)
PRODUCT.md      Product thesis, user flows, and design principles
CHANGELOG.md    Required on every PR (reason + progress)
```

## App surfaces

| Path                                                            | What it is                                                        |
| --------------------------------------------------------------- | ----------------------------------------------------------------- |
| `/`                                                             | Marketing landing                                                 |
| `/docs`                                                         | MCP client setup (Claude, Cursor, Codex, and others)              |
| `/docs.md`                                                      | MCP client guides as markdown                                     |
| `/llms.txt`                                                     | Plain-text agent overview: MCP endpoint, sign-in, tools, and docs |
| `/legal`, `/legal/terms`, `/legal/privacy`, `/legal/disclaimer` | Legal pages                                                       |
| `/auth/*`                                                       | Sign-in, sign-up, and the rest of the Better Auth views           |
| `/desktop`                                                      | Own desktop, or `?member=` to watch a teammate                    |
| `/settings/*`                                                   | Account, organizations, billing                                   |
| `/organization/*`                                               | Team people, billing, and org settings                            |

`/desktop` still loads before a desktop image is built. Start and pause go to the host-agent over NATS. The audit stream and the VNC websocket are served by the realtime process (default `http://localhost:3001`). The default runtime is microsandbox, with no `E2B_*` values. Set `DESKTOP_RUNTIME=e2b` and the E2B template only when that stack should boot the desktop. MCP URL, audit, and team controls still render.

The console is a paper/ink canvas (`data-marketing`). Theme follows `next-themes` (`d` toggles light/dark when focus is not in a field). Portaled menus and dialogs read the same tokens from `html[data-ink]`.

## Plans

Limits live in [packages/plans/src/plans.ts](packages/plans/src/plans.ts). Paid plans come from a private payment service. With `PAYMENT_SERVICE_URL` empty, everyone is on Free.

| Plan     | Status       | Price           | MCP calls / day | Snapshots | Audit   | Shared VNC | Handoff |
| -------- | ------------ | --------------- | --------------- | --------- | ------- | ---------- | ------- |
| Free     | open         | $0              | 1000            | 1         | 7 days  | watch      | no      |
| Personal | not launched | $19 / mo        | unlimited       | 10        | 30 days | watch      | no      |
| Team     | not launched | $39 / seat / mo | unlimited       | 25        | 90 days | watch      | yes     |

The Free catalog allows 1000 MCP calls per day. `entitlementsForRuntime` clears that cap when `NODE_ENV` is `development`, which is how `pnpm dev` runs.

## HTTP API

Auth is a session cookie, except MCP which uses OAuth (`@better-auth/mcp`).

| Method       | Path                                       | Purpose                                      |
| ------------ | ------------------------------------------ | -------------------------------------------- |
| `*`          | `/api/auth/*`                              | Better Auth                                  |
| `*`          | `/mcp`, `/api/mcp`                         | Authenticated MCP                            |
| `GET`        | `/api/desktop`                             | Own desktop, audit, snapshots, entitlement   |
| `POST`       | `/api/desktop/start`                       | Boot or resume                               |
| `POST`       | `/api/desktop/pause`                       | Pause the VM                                 |
| `POST`       | `/api/desktop/terminate`                   | Destroy the sandbox                          |
| `POST`       | `/api/desktop/takeover`                    | Owner lock                                   |
| `POST`       | `/api/desktop/share`                       | Share with the org or keep private           |
| `GET`/`POST` | `/api/desktop/snapshots`                   | List or create a checkpoint                  |
| `POST`       | `/api/desktop/snapshots/:id/restore`       | Restore                                      |
| `DELETE`     | `/api/desktop/snapshots/:id`               | Delete                                       |
| `GET`        | `/api/desktop/team`                        | Org member strip                             |
| `GET`        | `/api/desktop/team/:memberUserId`          | Teammate desktop                             |
| `POST`       | `/api/desktop/team/:memberUserId/takeover` | Team handoff                                 |
| `GET`        | `/api/desktop/events`                      | SSE: `sync`, `audit`, `desktop`, `snapshots` |
| `GET`        | `/api/billing/summary`                     | Billing summary for the signed-in user       |

## MCP Tools

All tools are served from `/mcp` via [server/routes/mcp/index.ts](apps/web/server/routes/mcp/index.ts) and respect the active human-takeover lock. `/api/mcp` still answers as an alias.

| Tool                 | Purpose                                                                                |
| -------------------- | -------------------------------------------------------------------------------------- |
| `desktop_status`     | Inspect desktop runtime state and takeover lock                                        |
| `desktop_browser`    | Drive the desktop browser                                                              |
| `desktop_ui`         | Inspect and interact with Linux UI elements                                            |
| `desktop_screenshot` | Capture a screenshot of the desktop                                                    |
| `desktop_click`      | Coordinate pointer click fallback                                                      |
| `desktop_type`       | Type text into the focused window, and press Return when `pressEnter` is set           |
| `desktop_shell`      | Execute shell commands inside the desktop                                              |
| `desktop_file`       | Read or write the guest path the caller passes                                         |
| `desktop_snapshot`   | List, create, and restore desktop snapshots                                            |
| `request_human`      | Ask the person to finish 2FA, a captcha, SSO, a push approval, or a passkey            |
| `check_human_status` | Read pending, resolved, declined, or expired for one help request                      |
| `submit_code`        | Type a 2FA code for one pending help request. The code is not written to the audit log |

Connect any MCP-compatible client to your deployment's `/mcp` endpoint:

```json
{
  "mcpServers": {
    "kompyutah": {
      "url": "http://localhost:3000/mcp"
    }
  }
}
```

## Quick Start

### Prerequisites

- Node.js 20.9.0 or newer, and pnpm 10.34.6 (`package.json` and `mise.toml` pin that pnpm version)
- Docker, for local Postgres 17, NATS, RustFS, and Vault via [compose.yaml](compose.yaml), and for the microsandbox guest image when you want a live desktop
- **For live desktop microVMs**: A Linux host with `/dev/kvm` (or Apple Silicon M3+ on macOS 15+ running a Lima Linux VM with nested virtualization)

### Local Setup

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Create `.env` from [.env.example](.env.example) and set `BETTER_AUTH_SECRET` (for example with `openssl rand -base64 32`):

   ```bash
   cp .env.example .env
   ```

3. Start local infrastructure (Postgres 17, NATS, RustFS, and Vault dev). Session reads fail with `Failed to get session` if Postgres is down. Sign-in and `pnpm dev` need only Postgres and `DATABASE_URL`; Vault is not required for local app development.

   ```bash
   mise run infra
   ```

   The task uses Docker Compose project `kompyutah` so an existing Postgres container can be reused. If the Compose plugin is missing, run `docker compose -p kompyutah up -d --wait` instead.

4. Run database migrations:

   ```bash
   pnpm db:migrate
   ```

5. Start the site, the fake host-agent, one scheduler, and realtime. The site listens at `http://localhost:3000`. Realtime listens at `http://localhost:3001`. `pnpm dev` starts only Next.js.

   ```bash
   mise run dev
   ```

### Environment Variables

See [.env.example](.env.example) for defaults.

| Variable                                          | Required         | Description                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                    | Yes              | PostgreSQL connection string                                                                                                                                                                                                                                                                                     |
| `NEXT_PUBLIC_APP_URL`                             | Yes              | Public web app URL (`http://localhost:3000` in dev)                                                                                                                                                                                                                                                              |
| `NEXT_PUBLIC_POSTHOG_KEY`                         | No               | PostHog project token. Empty disables analytics. Inlined at build time, so a change needs a rebuild                                                                                                                                                                                                              |
| `NEXT_PUBLIC_POSTHOG_HOST`                        | No               | PostHog ingest host. Defaults to `https://us.i.posthog.com`. A managed proxy such as `https://t.kompyutah.com` is valid. Inlined at build time                                                                                                                                                                   |
| `NEXT_PUBLIC_POSTHOG_UI_HOST`                     | No               | Declared for `readPostHogClientConfig`. `startPostHog` and `proxy` do not pass it, so `posthog.init` and the CSP headers follow the API host                                                                                                                                                                     |
| `BETTER_AUTH_URL`                                 | Yes              | Base URL serving `/api/auth`                                                                                                                                                                                                                                                                                     |
| `BETTER_AUTH_SECRET`                              | Yes              | 32+ byte signing secret (`openssl rand -base64 32`)                                                                                                                                                                                                                                                              |
| `TWITTER_CLIENT_ID` / `TWITTER_CLIENT_SECRET`     | No               | X (Twitter) OAuth 2.0 credentials                                                                                                                                                                                                                                                                                |
| `E2B_API_URL` / `E2B_API_KEY` / `E2B_SANDBOX_URL` | For E2B          | Used only when `DESKTOP_RUNTIME=e2b`. API endpoint, key, and sandbox routing URL                                                                                                                                                                                                                                 |
| `E2B_DESKTOP_TEMPLATE`                            | For E2B          | Template name when `DESKTOP_RUNTIME=e2b` (`kompyutah-desktop`)                                                                                                                                                                                                                                                   |
| `DESKTOP_RUNTIME`                                 | No               | `microsandbox` (default) or `e2b`                                                                                                                                                                                                                                                                                |
| `MICROSANDBOX_DESKTOP_IMAGE`                      | For microsandbox | OCI image, default `kompyutah-desktop:local`                                                                                                                                                                                                                                                                     |
| `MICROSANDBOX_DESKTOP_MEMORY_MIB`                 | No               | Guest RAM in MiB, default `1536` (1.5 GiB). Plan about 2 GiB of host RAM per desktop once Chrome is open                                                                                                                                                                                                         |
| `NATS_URL`                                        | No               | Default `nats://127.0.0.1:4222`. A token (`nats://<token>@host:4222`) or user and password (`nats://user:pass@host:4222`) in the URL is sent as NATS auth. The process logs the host only. Control, the host-agent, the scheduler, and realtime use it                                                           |
| `NEXT_PUBLIC_REALTIME_URL`                        | No               | Browser origin for the desktop event stream and the VNC websocket. Default `http://localhost:3001`                                                                                                                                                                                                               |
| `VAULT_ADDR` / `VAULT_TOKEN`                      | No               | When `VAULT_ADDR` is set, each process reads KV `secret/data/kompyutah` once at boot. Unset keeps the `.env` boot                                                                                                                                                                                                |
| `MICROSANDBOX_VNC_BIND`                           | No               | Address new guest VNC sockets bind. Default `127.0.0.1`. On a split deploy set `0.0.0.0` so realtime can dial the guest. A stored `desktop.sandbox_id` is the sandbox name. Resume reuses that sandbox's disk when the file is still there. A missing catalog entry and a missing disk log `DESKTOP_FRESH_DISK`. |
| `MICROSANDBOX_VNC_HOST`                           | No               | Name other containers use to dial the guest. Default `127.0.0.1`. host-agent publishes it on the capacity fact and the scheduler stores it on `host.vnc_host`                                                                                                                                                    |
| `DESKTOP_IDLE_MS`                                 | No               | Scheduler idle window before it asks host-agent to stop the guest. Default `1200000`. `0` turns idle pause off. The row stays `running` until that stop is confirmed                                                                                                                                             |
| `PAYMENT_SERVICE_URL` / `PAYMENT_SERVICE_TOKEN`   | For billing      | Base URL and bearer token of the private payment service. The web server calls it for entitlements, offers, and checkouts. Empty means billing is off and everyone is on Free                                                                                                                                    |
| `NEXT_PUBLIC_ROBINHOOD_RPC_URL`                   | No               | RPC for Robinhood Chain (4663) on the billing page. Empty uses viem's default. An anvil fork of mainnet keeps chain id 4663. Inlined at build time                                                                                                                                                               |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`            | No               | WalletConnect Cloud project ID. Empty leaves WalletConnect out of the wallet list; browser wallets and Coinbase Wallet still work. Inlined at build time                                                                                                                                                         |
| `NEXT_PUBLIC_KOMP_BURNER`                         | No               | `1` adds a burner wallet to the list in development only. Its key is made in the browser and kept in localStorage. A production build never contains it                                                                                                                                                          |

## Desktop Infrastructure (E2B)

The E2B Embed stack lives in [infra/e2b/compose.yaml](infra/e2b/compose.yaml), separate from the root app Postgres [compose.yaml](compose.yaml). Do not merge them. The Embed stack binds host port 5432, so do not run it on the same machine as the app Postgres container. On the machine where Compose runs, the API uses host networking and listens on port 3000.

1. On a Linux host with `/dev/kvm`, start the stack:

   ```bash
   cd infra/e2b && docker compose up -d --wait
   ```

   `docker compose up` does not publish port 13000. On that Compose machine the API listens on port 3000 and the client proxy listens on port 3002. Do not run this stack on the same machine as `pnpm dev`, because the app also uses port 3000 and the root Postgres container also uses port 5432. Run Embed in a Linux VM, then forward guest port 3000 to host port 13000 and guest port 3002 to host port 13002. Set `DESKTOP_RUNTIME=e2b`, `E2B_API_URL=http://127.0.0.1:13000`, and `E2B_SANDBOX_URL=http://127.0.0.1:13002`. Copy `E2B_API_KEY` from `docker compose exec ready cat /run/e2b/sdk.env`.

2. From the repository root, with `E2B_API_KEY` set in the root `.env`, build and register the `kompyutah-desktop` template. The script exits when that key is empty.

   ```bash
   ./scripts/build-desktop-template.sh
   ```

3. Refresh pinned upstream Embed files when needed:

   ```bash
   ./scripts/fetch-e2b-embed.sh
   ```

## Desktop on microsandbox

microsandbox is the default desktop runtime. `DESKTOP_RUNTIME=e2b` selects the E2B embed stack. With the default, the app does not read `E2B_API_URL` or `E2B_API_KEY`. The guest image is the `microsandbox` target of `infra/e2b/desktop-template/e2b.Dockerfile`. It has the Paper/Ink wallpaper, Quickshell, headed Chrome on CDP `127.0.0.1:9222`, noVNC, and the guest CLIs the MCP server runs (`agent-browser`, `agent-desktop`, `xdotool`, mise). Build and load steps are in [infra/microsandbox/README.md](infra/microsandbox/README.md). Each desktop uses `MICROSANDBOX_DESKTOP_MEMORY_MIB` (default 1536). Leave about 2 GiB of host RAM per desktop once Chrome is open.

The host-agent process starts the microVMs. Next.js asks that process over NATS. The host that runs the host-agent needs:

```text
--device /dev/kvm
```

Mount a persistent volume at `/var/lib/microsandbox` and set `MSB_HOME` to that path. Load the desktop image into that store once with `msb image load`. The exact settings, env vars, and first-deploy command are in [infra/microsandbox/README.md](infra/microsandbox/README.md).

## Scripts & Tooling

| Script          | Command              | Description                                                                   |
| --------------- | -------------------- | ----------------------------------------------------------------------------- |
| `dev`           | `mise run dev`       | Next.js, fake host-agent, scheduler, and realtime. `pnpm dev` is Next.js only |
| `build`         | `pnpm build`         | Build production bundle                                                       |
| `start`         | `pnpm start`         | Start production server                                                       |
| `typecheck`     | `pnpm typecheck`     | Run TypeScript (`tsc --noEmit`)                                               |
| `lint`          | `pnpm lint`          | Run `oxlint`                                                                  |
| `format`        | `pnpm format`        | Format codebase with `oxfmt`                                                  |
| `db:generate`   | `pnpm db:generate`   | Generate Drizzle migrations                                                   |
| `db:migrate`    | `pnpm db:migrate`    | Apply Drizzle migrations                                                      |
| `db:studio`     | `pnpm db:studio`     | Open Drizzle Studio                                                           |
| `auth:generate` | `pnpm auth:generate` | Regenerate Better Auth Drizzle schema                                         |

Pre-commit hooks (Husky + `lint-staged`) automatically run `oxlint` and `oxfmt` on staged files. Add shadcn/ui primitives with `npx shadcn@latest add <component>`.

## Documentation

- [CONTRIBUTING.md](CONTRIBUTING.md): Local setup, scripts, and pull request rules
- [PRODUCT.md](PRODUCT.md): Product thesis, user flows, and design principles
- [CHANGELOG.md](CHANGELOG.md): Required before a PR. Each entry needs a Reason and a Progress line
- [infra/e2b/README.md](infra/e2b/README.md): Self-hosted E2B Embed setup notes
- [infra/e2b/desktop-template/README.md](infra/e2b/desktop-template/README.md): `kompyutah-desktop` image stack and build guide
- [docs/deploy.md](docs/deploy.md): One image per process, env names, and the internal network
- [AGENTS.md](AGENTS.md): Next.js notes for coding agents

## License

Kompyutah is dual licensed. You may use it under either license.

- [MIT License](LICENSE-MIT)
- [Apache License 2.0](LICENSE-APACHE)

`LICENSE-MIT` names the copyright holder as Kompyutah, 2026, the same name and year as the site footer. `LICENSE-APACHE` is the Apache License 2.0 text. Packages you install keep their own licenses.

## AI Policy

AI-assisted contributions require an accepted issue, disclosure, and human review. Unsolicited AI PRs will be closed. See `AGENTS.md`.
