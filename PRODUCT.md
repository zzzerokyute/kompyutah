# Kompyutah

A persistent cloud desktop for your AI agent. It gives one machine per user, driven through one MCP endpoint, and watched or controlled live in the browser over VNC.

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

**Kompyutah's thesis:** Give every person one dedicated, hardware-isolated cloud desktop that keeps its files and browser profile on disk, and connects to any AI client through one MCP endpoint. The same desktop stays visible in the browser.

---

## Core Product Pillars

### 1. One persistent desktop, one user

Each person gets an isolated Linux GUI desktop. The display is X11, with a terminal, and Google Chrome Stable on amd64 or Chromium on arm64. Both are launched as `/usr/local/bin/kompyutah-chrome`. Files live under `$HOME`. After 20 minutes idle the default runtime stops the VM and keeps the sandbox disk. Files and the Chrome profile remain. Chrome starts again at `about:blank`. Terminal processes are gone.

### 2. One MCP endpoint

There is nothing to install on the person's computer. Point Claude Desktop, Cursor, or any MCP-compatible client at one authenticated URL:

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

Through that single endpoint, the agent receives browser (`desktop_browser`), native UI (`desktop_ui`), screenshot, click, type, shell, file, snapshot, and human-help tools (`desktop_screenshot`, `desktop_click`, `desktop_type`, `desktop_shell`, `desktop_file`, `desktop_snapshot`, `request_human`, `check_human_status`, `submit_code`).

### 3. Live browser VNC & human takeover

Open any browser tab to view the desktop over VNC in real time:

- **Watch** what the agent is clicking, typing, and running.
- **Take over** the cursor and keyboard. Mutating tools stay blocked while you hold control. Screenshot, browser, and UI reads still run, except during a pending 2FA, passkey, or SSO help request.
- **Hand control back** with `human.release`. The audit trail records desktop tools that change or observe the machine, plus takeover, release, and help events. `desktop_status` and `check_human_status` do not write a row.

---

## Target Users & Plans

Free is open. Personal is live now by card at $19 a month, plus tax at checkout, or with $KOMP. Team plans are coming later. Billing settings hide the card rail when it is off, and they offer $KOMP for Personal when the deployment has a payment service. Without one they say billing is not set up. Card refunds and cancellation are on `/legal/refunds`. Support is `contact@kompyutah.com`.

$KOMP costs 15% less than card, at the discount the payment service offers: $16.15 a month for Personal against $19 by card. A $KOMP payment goes through KompPay, a non-upgradeable contract on Robinhood Chain, to the Kompyutah treasury, a 2-of-3 Safe multisig that also owns the contract. By default all of it goes to the treasury and none is burned. The burn share can be set from 0% to 10%, and a change to it or to the price waits 48 hours. The treasury's target split is policy run from the Safe, not code in the contract: 50% to 60% for compute providers (official Kompyutah servers in Phases 1 and 2, external node operators in Phase 4), 20% to 25% for $KOMP stakers (Phase 3, through a separate contract once recurring revenue is steady), 10% to 15% for partners and ecosystem integrations, and 5% to 10% for a protocol buffer or burn.

| Plan     | Price                              | Status | Included                                                                                                               |
| -------- | ---------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------- |
| Free     | $0                                 | Open   | 1 desktop, 1000 MCP calls per day in production, 1 snapshot, 7-day audit list, shared watch                            |
| Personal | $19/mo by card, or 74,000 $KOMP/mo | Open   | Unlimited MCP calls, 10 snapshots, 30-day audit list                                                                   |
| Team     | $39/seat/mo in the catalog         | Locked | 25 snapshots, 90-day audit list, organization roles, shared watch. Teammate takeover needs an active team subscription |

A desktop is 2 vCPU and 1536 MiB of RAM on microsandbox, with an 8 GiB root disk. The E2B template is 2 vCPU and 2048 MB. Every desktop uses that deployment's one image. There is no per-team image and no team SSO.

---

## Primary User Flows

1. **Sign up & authenticate**: New users sign in with X, an email code, or an email link. Email code and email link create an account on first use. Password sign-up is disabled.
2. **Provision or resume desktop**: On first launch, Kompyutah boots the desktop from the deployment image. A later visit starts that same sandbox again. Files on the disk remain. The live session starts over, and Chrome opens `about:blank`.
3. **Connect an AI client**: User copies the `mcp.json` snippet with the kompyutah MCP URL and pastes it into their MCP client. No local agent install is required.
4. **Watch & step in over VNC**: User watches the agent execute tasks in `/desktop` via the browser VNC frame, clicks **take over** whenever human input is needed (e.g., approving a login), and releases control back to the agent.
5. **Checkpoint & audit**: User inspects the tool-call and human-handoff audit trail, or saves/restores desktop snapshots before risky runs.

---

## Non-Goals

- **Not an ephemeral high-concurrency VM swarm API**: Kompyutah optimizes for long-lived personal desktops rather than spinning up hundreds of disposable stateless scraping boxes per second.
- **Not a local-laptop control daemon**: Kompyutah never asks to install accessibility agents or screen-recording hooks on a user's personal macOS/Windows machine.
- **Not a cloud gaming or GPU workstation service**: Compute is sized for browser automation, office/dev tools, and GUI agent workflows (`2 vCPU`, `1536 MiB` RAM).

---

## Technical Architecture

Aligned with the current repository structure:

- **Web App & Marketing (`apps/web/app/`, `apps/web/components/`)**
  - Next.js 16 (App Router, React 19), Tailwind CSS v4, and shadcn/ui.
  - Marketing landing page at `apps/web/app/(marketing)/` featuring the interactive hero collage and simulated VNC sandbox preview (`apps/web/components/marketing/`).
  - Auth routes under `apps/web/app/auth/[path]/` and account settings under `apps/web/app/settings/[path]/`.
- **API & Auth (`apps/web/server/`)**
  - Elysia v2 mounted at `/api` (`apps/web/server/index.ts`), forwarding `/api/auth/*` to Better Auth.
  - Better Auth configured in `packages/auth/src/config.ts` (X sign-in, email code, and email link; password sign-up disabled) backed by PostgreSQL 17 (`compose.yaml`) and Drizzle ORM (`apps/web/server/db/schema.ts`).
- **Desktop Runtime**
  - The default is microsandbox on a Linux host with `/dev/kvm`. `DESKTOP_RUNTIME=e2b` selects the self-hosted E2B Embed stack in `infra/e2b/compose.yaml`, which runs Firecracker microVMs.
  - Next.js records the desktop and asks the host-agent over NATS. The host-agent starts and stops the guest. One scheduler pauses idle desktops. The realtime process serves the audit stream and the VNC websocket.
  - Idle pause stops the microsandbox VM and keeps the sandbox disk. Guest memory is not kept, so open tabs and processes are gone on resume. That is expected. The E2B stack is the optional path. It includes the client proxy, the `base-template` service, Vector, and ClickHouse.
- **Agent & Browser Bridges (`apps/web/server/routes/mcp/`, `infra/e2b/desktop-template/`)**
  - **MCP Server**: Authenticated MCP endpoint exposing `desktop_browser`, `desktop_ui`, and coordinate/shell/file/snapshot/human-help tools (`desktop_screenshot`, `desktop_click`, `desktop_type`, `desktop_shell`, `desktop_file`, `desktop_snapshot`, `request_human`, `check_human_status`, `submit_code`).
  - **VNC Browser Proxy**: The realtime process authenticates the websocket and streams the live desktop to the browser. Takeover blocks mutating MCP tools while a person holds control. Screenshot, browser, and UI reads are blocked only during a 2FA, passkey, or SSO help request. `desktop_status` and `check_human_status` do not write audit rows.

---

## Brand & Design Principles

- **Voice**: Calm, lowercase, direct, and technically honest. No manufactured hype or disposable SaaS buzzwords.
- **Visual Language**: Heyclicky-inspired desktop-collage ergonomics blended with a soyacomu-inspired anime-tech zine aesthetic:
  - Warm sketchbook paper (`#FAF9F5`) and midnight ink (`#12151B`) over a subtle cyan graph-paper grid.
  - Clean OS window chrome (`Inter` + `Geist Mono`), tactile Aqua/paper pills, and die-cut anime spot illustrations (`public/art/`).
  - Sparse `Caveat` margin annotations (`.font-note`), crimson-marker highlights (`#D92B2B`), ballpoint-blue accents (`#2442D8`), and tactile interactivity (draggable hero windows/stickers, clickable ID-photo operator mascot, and a 3-ink footer sketchpad).

---

## Current Status & Roadmap

### Implemented Today

- Marketing landing page with Free open. Personal and Team are locked.
- Better Auth with PostgreSQL 17 and Drizzle, including X sign-in, email code, email link, and organizations. Email code and email link create an account on first use. Password sign-up is disabled.
- Desktop lifecycle on microsandbox by default, with optional E2B. Idle pause, snapshots, `/desktop` VNC, MCP tools, takeover, and the audit list are in the app.

### Roadmap

- Launch paid Personal and Team on the hosted service: card for both, and $KOMP at a discount for Personal.
- A choice of desktop image per team. Today every desktop uses the deployment's one image.
- Team identity SSO. Sign-in today is X, an email code, or an email link. `sso` on a help request is a login-prompt kind, not organization SSO.
