<div align="center">

<img src="public/art/readme-banner.png" alt="Kompyutah — persistent cloud desktop for your AI agent" width="100%" />

![Status: Private & Proprietary](https://img.shields.io/badge/Status-Private_Proprietary-12151B?style=flat-square)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=flat-square)
![React 19](https://img.shields.io/badge/React-19-149ECA?style=flat-square)
![Elysia v2](https://img.shields.io/badge/Elysia-v2-3B82F6?style=flat-square)
![Better Auth 1.7](https://img.shields.io/badge/Better_Auth-1.7-111827?style=flat-square)
![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square)
![E2B Firecracker](https://img.shields.io/badge/E2B-Firecracker-F97316?style=flat-square)

# Kompyutah

<p>
  <b>A persistent cloud desktop for your AI agent</b> — one Firecracker microVM per user, controlled over a single authenticated MCP endpoint and watched or taken over live in the browser via VNC.
</p>

<p>
  <a href="#overview">Overview</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#mcp-tools">MCP Tools</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#desktop-infrastructure-e2b">Desktop Infra</a> ·
  <a href="#scripts--tooling">Scripts</a>
</p>

</div>

---

## Overview

Running computer-use agents on a personal laptop exposes local files and fights over the cursor; running them in stateless sandboxes forces re-authentication on every task. Kompyutah gives each user a dedicated, persistent Linux GUI desktop that stays signed in across pauses and connects to any MCP client without a local daemon.

- **Persistent Linux GUI Desktop**: Dedicated Ubuntu 24.04 microVM (`Xvfb` `DISPLAY=:99`, `openbox`, headed Chrome for Testing on CDP `127.0.0.1:9222`, persistent `/home/agent`) that pauses when idle and resumes with sessions and files intact.
- **Single Authenticated MCP Endpoint (`/mcp`)**: OAuth-protected via `@better-auth/mcp`, exposing browser (CDP), native UI (AT-SPI), coordinate GUI, shell, file, and VM snapshot tools. `/api/mcp` still answers as an alias.
- **Live Browser VNC & Human Takeover (`/desktop`)**: Real-time `noVNC` stream with an active takeover lock that pauses incoming MCP mutations while a human steps in for 2FA, SSO, or CAPTCHAs, while recording an audit trail.
- **Auth, Organizations & Billing**: Better Auth (email/password and X/Twitter OAuth, organizations, account settings) backed by PostgreSQL 17 + Drizzle ORM, plus Stripe billing (`Personal` and `Team` plans).

## Architecture

```mermaid
flowchart LR
  Client["Browser / MCP Client"] --> Web["Next.js 16 + Elysia v2 (/api/auth, /mcp, /api/desktop, /api/billing)"]
  Web --> DB["PostgreSQL 17 (Drizzle ORM)"]
  Web --> E2B["E2B Embed (infra/e2b)"]
  E2B --> VM["Firecracker Desktop MicroVM (Xvfb, noVNC :6080, Chrome CDP :9222, AT-SPI)"]
```

### Repository Layout

```text
app/            Next.js 16 App Router pages ((marketing), (authenticated)/desktop, auth, settings, organization, api)
components/     Marketing collage, VNC desktop viewer, and shadcn/ui primitives
server/         Elysia v2 API (/api/*), Better Auth config, Drizzle schema & migrations, MCP server, E2B client
lib/            Shared auth client, Eden API client, plan definitions, and server helpers
infra/e2b/      Pinned E2B Embed Compose stack and kompyutah-desktop Dockerfile/runtime scripts
scripts/        Template build (build-desktop-template.sh) and E2B Embed sync (fetch-e2b-embed.sh)
PRODUCT.md      Product thesis, user flows, plans, and architecture notes
```

## MCP Tools

All tools are served from `/mcp` via [server/routes/mcp/index.ts](server/routes/mcp/index.ts) and respect the active human-takeover lock. `/api/mcp` still answers as an alias.

| Tool                 | Purpose                                                                  |
| -------------------- | ------------------------------------------------------------------------ |
| `desktop_status`     | Inspect desktop runtime state and takeover lock                          |
| `desktop_browser`    | Drive persistent Chrome via `agent-browser` over CDP (`127.0.0.1:9222`)  |
| `desktop_ui`         | Inspect and interact with Linux UI elements via `agent-desktop` (AT-SPI) |
| `desktop_screenshot` | Capture a screenshot of `DISPLAY=:99`                                    |
| `desktop_click`      | Coordinate pointer click fallback on X11                                 |
| `desktop_type`       | Keyboard typing and key-combo fallback on X11                            |
| `desktop_shell`      | Execute shell commands inside the desktop VM                             |
| `desktop_file`       | Read and write files inside `/home/agent`                                |
| `desktop_snapshot`   | List, create, and restore VM snapshots                                   |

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

- Node.js `20+` and `pnpm`
- Docker (for local PostgreSQL 17 via [compose.yaml](compose.yaml))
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

3. Start PostgreSQL 17:

   ```bash
   docker compose up -d
   ```

4. Run database migrations:

   ```bash
   pnpm db:migrate
   ```

5. Start the development server at `http://localhost:3000`:

   ```bash
   pnpm dev
   ```

### Environment Variables

See [.env.example](.env.example) for defaults.

| Variable                                                         | Required    | Description                                            |
| ---------------------------------------------------------------- | ----------- | ------------------------------------------------------ |
| `DATABASE_URL`                                                   | Yes         | PostgreSQL connection string                           |
| `NEXT_PUBLIC_APP_URL`                                            | Yes         | Public web app URL (`http://localhost:3000` in dev)    |
| `BETTER_AUTH_URL`                                                | Yes         | Base URL serving `/api/auth`                           |
| `BETTER_AUTH_SECRET`                                             | Yes         | 32+ byte signing secret (`openssl rand -base64 32`)    |
| `TWITTER_CLIENT_ID` / `TWITTER_CLIENT_SECRET`                    | No          | X (Twitter) OAuth 2.0 credentials                      |
| `E2B_API_URL` / `E2B_API_KEY` / `E2B_SANDBOX_URL`                | For VMs     | E2B Embed API endpoint, key, and sandbox routing URL   |
| `E2B_DESKTOP_TEMPLATE`                                           | For VMs     | Desktop template name (`kompyutah-desktop`)            |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `STRIPE_PRICE_*` | For billing | Stripe checkout, webhooks, and Personal/Team price IDs |

## Desktop Infrastructure (E2B)

The microVM runtime lives in [infra/e2b/compose.yaml](infra/e2b/compose.yaml) (separate from the root app Postgres [compose.yaml](compose.yaml) — do not merge them).

1. On a Linux host with `/dev/kvm`, start the E2B Embed stack and forward guest port `3000` to host port `13000` (`E2B_API_URL=http://127.0.0.1:13000`):

   ```bash
   cd infra/e2b && docker compose up -d --wait
   ```

2. Build and register the `kompyutah-desktop` template:

   ```bash
   ./scripts/build-desktop-template.sh
   ```

3. Refresh pinned upstream Embed files when needed:

   ```bash
   ./scripts/fetch-e2b-embed.sh
   ```

## Scripts & Tooling

| Script          | Command              | Description                           |
| --------------- | -------------------- | ------------------------------------- |
| `dev`           | `pnpm dev`           | Start Next.js dev server              |
| `build`         | `pnpm build`         | Build production bundle               |
| `start`         | `pnpm start`         | Start production server               |
| `typecheck`     | `pnpm typecheck`     | Run TypeScript (`tsc --noEmit`)       |
| `lint`          | `pnpm lint`          | Run `oxlint`                          |
| `format`        | `pnpm format`        | Format codebase with `oxfmt`          |
| `db:generate`   | `pnpm db:generate`   | Generate Drizzle migrations           |
| `db:migrate`    | `pnpm db:migrate`    | Apply Drizzle migrations              |
| `db:studio`     | `pnpm db:studio`     | Open Drizzle Studio                   |
| `auth:generate` | `pnpm auth:generate` | Regenerate Better Auth Drizzle schema |

Pre-commit hooks (Husky + `lint-staged`) automatically run `oxlint` and `oxfmt` on staged files. Add shadcn/ui primitives with `npx shadcn@latest add <component>`.

## Documentation

- [PRODUCT.md](PRODUCT.md) — Product thesis, user flows, plans, and design principles
- [infra/e2b/README.md](infra/e2b/README.md) — Self-hosted E2B Embed setup notes
- [infra/e2b/desktop-template/README.md](infra/e2b/desktop-template/README.md) — `kompyutah-desktop` image stack & build guide
- [AGENTS.md](AGENTS.md) — Next.js repository guidance for coding agents

## License & Access

**Proprietary — All Rights Reserved.**

This repository is private and **not open source**. Unauthorized copying, distribution, or public redistribution of any part of this codebase is prohibited.
