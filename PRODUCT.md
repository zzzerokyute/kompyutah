# Kompyutah

A persistent cloud desktop for your AI agent — one machine per user, driven through one MCP endpoint, and watched or controlled live in the browser over VNC.

---

## Problem & Thesis

Today, people run computer-use and coding agents in two broken ways:

1. **On their personal laptop**
   - The agent fights the user for the mouse and keyboard.
   - Shell and filesystem access expose personal files, SSH keys, and local browser sessions.
   - Tabs, terminals, and half-finished work die the moment the laptop sleeps or the lid closes.

2. **On stateless, ephemeral sandboxes**
   - Every task boots a blank machine with no cookies, no signed-in sessions, and no working memory.
   - Agents waste steps re-authenticating, re-installing tools, and rebuilding context from scratch.

**Kompyutah's thesis:** Give every person one dedicated, persistent, hardware-isolated cloud desktop that stays logged in, keeps its files and working memory on disk, and connects to any AI client via a single MCP endpoint — while remaining live, inspectable, and interruptible in the browser.

---

## Core Product Pillars

### 1. One persistent desktop, one user

Each person gets an isolated Linux GUI desktop (`X11`, Chromium, terminal, and a persistent `/home` workspace). When idle, the machine pauses cleanly and resumes with open tabs, auth cookies, files, and notes intact.

### 2. One MCP endpoint

Zero local daemon or fragile local browser driver. Point Claude Desktop, Cursor, or any MCP-compatible client at one authenticated URL:

`APP_URL` is that deployment's origin (`NEXT_PUBLIC_APP_URL`).

```json
{
  "mcpServers": {
    "kompyutah": {
      "url": "{APP_URL}/mcp"
    }
  }
}
```

Through that single endpoint, the agent receives unified browser (`desktop_browser` via `agent-browser` CDP), native UI (`desktop_ui` via `agent-desktop` AT-SPI), coordinate GUI, shell, file, and VM snapshot tools (`desktop_screenshot`, `desktop_click`, `desktop_type`, `desktop_shell`, `desktop_file`, `desktop_snapshot`).

### 3. Live browser VNC & human takeover

Open any browser tab to view `DISPLAY=:99` over VNC in real time:

- **Watch** what the agent is clicking, typing, and running.
- **Take over** the cursor and keyboard at any moment to handle 2FA/SSO prompts, CAPTCHAs, or nuanced edits — pausing agent actions cleanly while you hold control.
- **Hand control back** and review a chronological audit trail of every tool call and human intervention.

---

## Target Users & Plans

| Plan         | Price                           | Target User                                                               | Included                                                                                                                                                                                            |
| ------------ | ------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Personal** | `$19 / mo` _(7-day free trial)_ | Solo builders, researchers, and power users running daily agent workflows | 1 persistent cloud desktop (`4 vCPU · 8 GB RAM`), 1 dedicated MCP endpoint, live browser VNC & instant cursor takeover, persistent files/logins/memory, 30-day session audit trail                  |
| **Team**     | `$39 / seat / mo`               | Engineering and operations teams sharing visibility over autonomous work  | 1 persistent cloud desktop per team member, per-user MCP endpoints & role controls, shared browser VNC observation & handoff, custom base images & instant snapshots, 90-day audit trail & team SSO |

---

## Primary User Flows

1. **Sign up & authenticate**: New users sign in via X (Twitter) OAuth through Better Auth (`/auth/sign-in`). Existing email accounts can still sign in with email and password. New email sign-up, password reset, and email verification are disabled.
2. **Provision or resume desktop**: On first launch, Kompyutah boots the user's personal desktop VM from the base GUI template; subsequent visits resume the paused machine with prior workspace state intact.
3. **Connect an AI client**: User copies their personal `mcp.json` snippet and pastes it into their MCP client. No local agent install is required.
4. **Watch & step in over VNC**: User watches the agent execute tasks in `/desktop` via the browser VNC frame, clicks **take over** whenever human input is needed (e.g., approving a login), and releases control back to the agent.
5. **Checkpoint & audit**: User inspects the tool-call and human-handoff audit trail, or saves/restores desktop snapshots before risky runs.

---

## Non-Goals

- **Not an ephemeral high-concurrency VM swarm API**: Kompyutah optimizes for long-lived personal desktops rather than spinning up hundreds of disposable stateless scraping boxes per second.
- **Not a local-laptop control daemon**: Kompyutah never asks to install accessibility agents or screen-recording hooks on a user's personal macOS/Windows machine.
- **Not a cloud gaming or GPU workstation service**: Compute is sized for browser automation, office/dev tools, and GUI agent workflows (`4 vCPU · 8 GB RAM`).

---

## Technical Architecture

Aligned with the current repository structure:

- **Web App & Marketing (`app/`, `components/`)**
  - Next.js 16 (App Router, React 19), Tailwind CSS v4, and shadcn/ui.
  - Marketing landing page at `app/(marketing)/` featuring the interactive hero collage and simulated VNC sandbox preview (`components/marketing/`).
  - Auth routes under `app/auth/[path]/` and account settings under `app/settings/[path]/`.
- **API & Auth (`server/`)**
  - Elysia v2 mounted at `/api` (`server/index.ts`), forwarding `/api/auth/*` to Better Auth.
  - Better Auth configured in `server/auth.config.ts` (Twitter/X OAuth, email sign-in for existing accounts, email sign-up disabled) backed by PostgreSQL 17 (`compose.yaml`) and Drizzle ORM (`server/db/schema.ts`).
- **Desktop Runtime (`infra/e2b/`)**
  - Self-hosted E2B Embed stack (`infra/e2b/compose.yaml`, `infra/e2b/README.md`) running Firecracker microVMs on a Linux host with `/dev/kvm`.
  - Supports pause/resume VM persistence, custom base templates (`base-template`), client proxy routing, and logs/metrics via Vector and ClickHouse.
- **Agent & Browser Bridges (`server/routes/mcp/`, `infra/e2b/desktop-template/`)**
  - **MCP Server**: Per-user authenticated MCP endpoint exposing `desktop_browser` (`agent-browser` attached via CDP to persistent headed Chromium on `127.0.0.1:9222`), `desktop_ui` (`agent-desktop` over D-Bus/AT-SPI), and coordinate/shell/file/snapshot fallbacks (`desktop_screenshot`, `desktop_click`, `desktop_type`, `desktop_shell`, `desktop_file`, `desktop_snapshot`).
  - **VNC Browser Proxy**: Authenticated WebSocket/VNC bridge streaming `DISPLAY=:99` to the browser with a takeover lock that pauses incoming MCP GUI/shell/browser/UI mutations while the human holds control and records every event to the audit trail.

---

## Brand & Design Principles

- **Voice**: Calm, lowercase, direct, and technically honest — no manufactured hype or disposable SaaS buzzwords.
- **Visual Language**: Heyclicky-inspired desktop-collage ergonomics blended with a soyacomu-inspired anime-tech zine aesthetic:
  - Warm sketchbook paper (`#FAF9F5`) and midnight ink (`#12151B`) over a subtle cyan graph-paper grid.
  - Clean OS window chrome (`Inter` + `Geist Mono`), tactile Aqua/paper pills, and die-cut anime spot illustrations (`public/art/`).
  - Sparse `Caveat` margin annotations (`.font-note`), crimson-marker highlights (`#D92B2B`), ballpoint-blue accents (`#2442D8`), and tactile interactivity (draggable hero windows/stickers, clickable ID-photo operator mascot, and a 3-ink footer sketchpad).

---

## Current Status & Roadmap

### Implemented Today

- Redesigned marketing landing page (`app/(marketing)/`, `components/marketing/`): draggable Heyclicky-style desktop hero, original soyacomu-inspired interactive `OperatorIdMascot`, immediate interactive VNC sandbox preview with cursor takeover simulation, 3-panel visual storyboard, laptop-vs-cloud contrast strip, 2-tier pricing, and 3-ink `sketchpad.app`.
- Authentication & database foundation (`server/auth.config.ts`, `server/db/schema.ts`, `compose.yaml`): Better Auth with PostgreSQL 17 + Drizzle ORM user, session, account, and verification tables, mounted through Elysia at `/api`.
- Local microVM infrastructure stack (`infra/e2b/`): Pinned E2B Embed stack ready for Linux `/dev/kvm` hosting.

### Roadmap

- **Phase 1 — Live Persistent Desktops**: Build the custom E2B Ubuntu GUI template (`X11` + Chromium + VNC), add desktop lifecycle schema and Elysia routes (provision, wake/resume, pause, snapshot), and ship the authenticated `/desktop` browser VNC viewer.
- **Phase 2 — MCP Endpoint & Audit Trail**: Ship the per-user authenticated MCP endpoint (`click`, `type`, `screenshot`, `shell`, `fs`), live tool-call audit logging alongside the VNC stream, and human-takeover locking.
- **Phase 3 — Teams & Billing**: Add multi-seat organizations, shared VNC observation and handoff controls, custom base images, team SSO, and Stripe billing for Personal and Team plans.
