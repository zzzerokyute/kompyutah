# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- **Desktop restore, pause, and handoff keep the machine you already have**: Restoring a checkpoint builds the replacement sandbox first and only then swaps the desktop row and stops the old one. A failed restore leaves the old sandbox and row in place. Microsandbox restore uses `RestoreBuilder` with a new name and a VNC port stored on `desktop.vnc_port` (migration `0006`). The VNC proxy uses that port, and falls back to the hashed port only when a row has none yet. Full and filesystem checkpoints call `snapshotWith`. Full mode calls `.full()`. Filesystem mode leaves the default capture and is rejected when the saved scope is not disk. `kill` uses a 30 second `stopWithTimeout` and then `killWithTimeout`. A pause that is still `draining` after the stop bound throws, and a `pausing` row older than 60 seconds returns to `running` when the VM is still up. A second start while `starting` is inside that window returns 409. A `starting` row with no sandbox stays until the window ends, then becomes `error`. Deleting a checkpoint removes the row only after the runtime deletes it or confirms it is already gone. The desktop event stream does not subscribe if the request aborted during the sync read. VNC input while the viewer holds control updates `last_active_at` at most once a minute. Releasing control no longer resolves help requests. The console keeps the event stream open when the tab is hidden, replaces today's call count from the server sync, refetches once after UTC midnight, and shows `Agent resumed` only when the help queue is empty and nobody holds control. View-only teammates do not see Done or Can't do this.
  - **Reason**: Restore killed the current sandbox before the new one was ready. Pause, start, checkpoint delete, the event stream, and handoff could drop a desktop, leak a listener, or resolve the wrong help request.
  - **Progress**: Done. On the combined checkout, `mise exec -- pnpm lint`, `mise exec -- pnpm exec tsc --noEmit --incremental false`, and `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test 'server/lib/**/*.test.ts' 'lib/**/*.test.ts'` passed (112 tests). Restore and checkpoint capture were not run on a live VM: this machine has no `/dev/kvm`.

- **Workspace and Notes shortcuts follow the session home**: The top bar, dock, Openbox menu, and Super+E binding open `pcmanfm "$HOME/workspace"` and the notes terminal in `"$HOME/notes"` through `bash -lc`. Those shortcuts no longer point at `/home/agent/workspace` or `/home/agent/notes`.
  - **Reason**: The microsandbox image runs as root and `start-desktop.sh` sets `HOME=/root`. The E2B image runs as `agent` with `HOME=/home/agent`. A hardcoded `/home/agent` path misses the folders created under `$HOME`.
  - **Progress**: Done. Both image targets were rebuilt before the Super+E line was aligned to the same command. With `HOME=/root`, the commands resolve to `/root/workspace` and `/root/notes`. As `agent`, they resolve to `/home/agent/workspace` and `/home/agent/notes`. The image was not rebuilt again for that keybind.

- **Account settings hide closed email actions, and homepage copy matches the client**: Change email is not rendered. Name and avatar stay. An account with no credential provider sees a note that password sign-in is not offered, and that page does not request a password reset. Credential accounts still use the change-password form. The hero still copies the Cursor `mcp.json` snippet. Its toast names that file and points other clients to `/docs`. The storyboard copy button writes the MCP endpoint.
  - **Reason**: Account settings still offered change email, and accounts without a password could request a reset the server already closes. Both homepage buttons copied Cursor JSON. The hero toast told people to paste it into Claude Desktop, and the storyboard toast said it had copied the endpoint.
  - **Progress**: Done. `mise exec -- pnpm exec tsc --noEmit --incremental false` and `mise exec -- pnpm lint` passed. These components have no unit test harness. Server email routes are unchanged.

- **Operator access no longer sees private desktops or typed audit text**: A private desktop is open only to its owner. Organization owners and admins no longer view, stream, or take over it. Shared desktops stay open to members and admins as before. `desktop_type` and `desktop_shell` audit summaries store the action and a character count, plus exit or blocked flags. Key presses store a character count. Screenshot and submit-code failures no longer write the runtime error text into `desktop_audit_log.summary`. `scripts/scrub-audit-summaries.ts` can rewrite older rows. It was not run.
  - **Reason**: Audit rows kept the first characters of typed text and shell commands, and org admins could open a teammate's private VNC stream.
  - **Progress**: Done. `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test 'server/lib/**/*.test.ts' 'lib/**/*.test.ts'` passed (88 tests). The scrub script was not run. Existing database rows stay until someone runs it.

- **A desktop the app paused stays paused when microsandbox reports Crashed**: Pause writes `pausing` before `requestStop` and `stopWithTimeout` (30s, no `kill`). Reconcile maps `crashed` or `stopped` to `paused` when the row is `paused` or `pausing`, and leaves `pausing` alone while the VM is still running. A `crashed` VM whose row is `running` still becomes `error`. Reconcile no longer calls `pause` when it sees a resident pause. Opening an `error` row whose sandbox is `crashed` resumes that sandbox instead of treating it as missing. Idle still uses epoch milliseconds against `DESKTOP_IDLE_MS` (default 20 minutes): 16 minutes is not idle.
  - **Reason**: After the desktop reliability deploy, Linux `msb stop` ended runs with `termination_reason=InternalError` and status `Crashed`. The next reconcile tick turned every paused desktop into `error` and cleared `vnc_url`. The same tick also called `runtime.pause()` for any sandbox it observed as `paused`, which stopped two more VMs with no audit row. One of those had been active 16 minutes earlier, under the idle window, so idle-pause did not select it.
  - **Progress**: Done. `pnpm typecheck` and the node test suite passed. microsandbox was not run here: this VM has no `/dev/kvm`.

- **Coolify installs use pnpm 10.34.6**: `package.json` sets `packageManager` to `pnpm@10.34.6` and `license` to `MIT OR Apache-2.0`. The lockfile is unchanged.
  - **Reason**: Dependabot's overrides live in `pnpm-workspace.yaml`. pnpm 10 writes them into `pnpm-lock.yaml`, and pnpm 9 does not read that workspace file, so `pnpm install --frozen-lockfile` fails with `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`. With no `packageManager` field, Railpack selects pnpm 9 from `lockfileVersion` 9.0 (9.15.9 on Railpack 0.46.1), including when Coolify sets Node 24. Current Railpack installs pnpm from that field through Mise, not Corepack. Corepack is only used when `packageManager` names npm or Yarn. This repo has no Railpack, Nixpacks, or app Dockerfile that pins another pnpm.
  - **Progress**: Done. `corepack pnpm install --frozen-lockfile` with pnpm 10.34.6 succeeds. `pnpm typecheck` passes. `node --experimental-strip-types --import ./scripts/register-ts-hooks.mjs --test` passes (81 tests). Railpack 0.46.1 plans Mise `pnpm = "10.34.6"` and `pnpm install --frozen-lockfile`. The same planner without this field selects pnpm 9.15.9 from lockfile version 9. `railpack build` was not run because Docker is not installed here.

### Changed

- **Two X links in the footer**: The connect column lists `x (kompyutah)` at `https://x.com/getkompyutah`, then `x (dev)` at `https://x.com/0xkyute`.
  - **Reason**: `@getkompyutah` is the product account. `@0xkyute` stays the founder's dev account.
  - **Progress**: Done in `components/marketing/shell.tsx`. Twitter card metadata has no `site` or `creator` handle, and the site JSON-LD has no `sameAs`. README, docs, and legal pages do not link an X account.

- **Email sign-up closed, email sign-in kept**: `emailAndPassword` stays on with `disableSignUp: true` and `requireEmailVerification: false`, so an unverified email account can still `POST /api/auth/sign-in/email`. `POST /api/auth/sign-up/email`, password reset, and email verification reply 404 before Better Auth. The UI puts X on top, then an email form for existing accounts, with no sign-up or forgot-password link. Implicit account linking is off, `trustedProviders` is empty, and a local email must be verified before X attaches to the same user. No rows are deleted.
  - **Reason**: There is no mailer, so new email accounts and resets cannot be completed. The 15 existing email accounts must still be able to sign in.
  - **Progress**: Done. An X login whose email matches an unverified email account does not take over that account.

### Added

- **Official-links page and a dismissible announcement**: Marketing pages show a thin bar above the navbar: there is no $KOMP airdrop or eligibility checker, we never DM, and official links go to `/links`. The bar is the CTA cobalt (`--announce-bg` `#2b6ce6`, the aqua button's mid stop) with white text (`--announce-fg` `#ffffff`) in both paper and ink. White on that blue is 4.78:1. Dismiss writes `localStorage` and an inline script sets `data-kompyutah-announce="off"` before paint so a returning visitor does not see the bar flash. The signed-in app does not use the marketing shell, so the bar is not there. `/links` lists the same X, GitHub, and email targets as the footer, each with its handle or URL (`@getkompyutah · x.com/getkompyutah`, `@0xkyute · x.com/0xkyute`, `github.com/zzzerokyute`, `contact@kompyutah.com`), the Robinhood Chain contract `0x11582724a2ff273b156a88e349b453c6c4288ab4` with the hero copy chip, and a note that any other link, airdrop, eligibility checker, or DM is fake. The footer connect column and the hero chip link to `/links`. The page is on the sitemap.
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

- **PostHog `ui_host` when ingest goes through a proxy**: `posthog.init` sends `ui_host` so the toolbar and links open the PostHog app, not the API host. The UI host is `https://eu.posthog.com` only when the API host is exactly `https://eu.i.posthog.com`. Otherwise it is `https://us.posthog.com`, including the proxy `https://t.kompyutah.com`. `NEXT_PUBLIC_POSTHOG_UI_HOST` overrides that when the value is a valid `http` or `https` URL. A broken value is ignored. The CSP still allows the proxy origin in `script-src` and `connect-src` because the proxy also serves `/static`. The default asset host is not added when that origin is not in the map.
  - **Reason**: The deploy will set `NEXT_PUBLIC_POSTHOG_HOST=https://t.kompyutah.com`. Without `ui_host`, the toolbar points at the proxy. Without the proxy origin in the CSP, the script and the ingest request are blocked.
  - **Progress**: Done. `NEXT_PUBLIC_*` values are still inlined at build time.

- **PostHog in the client, off when the key is empty**: `posthog-js` is initialized from `instrumentation-client.ts` only when `NEXT_PUBLIC_POSTHOG_KEY` is set. The host comes from `NEXT_PUBLIC_POSTHOG_HOST`, default `https://us.i.posthog.com`. Pageviews follow the SDK default of `2026-08-30` (`history_change`). A signed-in user is identified with the Better Auth id, without an email. Sign-out, and a session that was identified and then becomes empty, calls `reset`. The `/api/desktop/vnc/` document path is not initialized. The app CSP adds the PostHog ingest and asset hosts to `connect-src` and `script-src` only when the key is set. The noVNC CSP does not change.
  - **Reason**: Product analytics should send nothing and should not loosen the CSP until the env is set. The noVNC document has its own CSP and must not load the PostHog script.
  - **Progress**: Done. `NEXT_PUBLIC_*` values are inlined at build time, so changing the key or the host needs a rebuild.

- **Handoff on `/desktop`**: While `request_human` is open, the desktop frame is accented and the handoff bar sits in the chrome, above the VNC view, without covering the screen. The banner shows the reason after URLs are stripped, the last action when there is one, and the deadline when the notice carries `expiresAt`. `Take control` uses the same toggle and then focuses the iframe. `Done, hand back` and `Can't do this` call `POST /api/desktop/help/resolve` (or the matching team route), release the viewer's takeover, and write an audit entry. A `declined` status plus an optional note comes back through `check_human_status`. For 2FA, passkey, and SSO, screenshots and browser or UI reads stop only after a person holds control. A hidden tab that has already allowed notifications shows a Notification. The tab title becomes `⏸ needs you · …` and returns when the request is finished. An `Agent resumed` toast appears when the queue is empty. `human.help.*` rows on the audit tape become cards, with a duration for the ones that finished.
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
