# Kompyutah verification map

This directory is the maintained source for verifying user-facing Kompyutah behavior. Read this index, then drive the matching feature file.

## Baseline preconditions

These are for `launch.sh` (Postgres and web only). The full stack (infra, host-agent on microsandbox, scheduler, realtime, web, payment service, fork) is `scripts/stack.sh`. See "Real stack" in `SKILL.md`.

- App URL is `http://127.0.0.1:3000`.
- Postgres is `postgres://kompyutah:kompyutah@localhost:5432/kompyutah`.
- Launch with `bash .cursor/skills/verify-kompyutah/scripts/launch.sh`.
- Run `bash .cursor/skills/verify-kompyutah/scripts/doctor.sh` and require exit 0 before the first drive.
- Drive only the Next process recorded in `.cursor/skills/verify-kompyutah/run/dev.pid`.

## Driving conventions

- Start from a signed-out browser unless the feature names a session.
- Prefer link names `open your desktop`, `read the docs`, and `back to kompyutah`.
- A redirect to `/auth/sign-in` is a result to record, not a failure to hide.
- Keep proof files under `.cursor/skills/verify-kompyutah/artifacts/`. Cleanup must not delete them.

## Features

- [Home](./home.md) covers the marketing page and the signed-out desktop link.
- [Sign-in](./sign-in.md) covers `/auth/sign-in` rendering.
- [Email OTP](./email-otp.md) covers email codes, magic links, and MCP OAuth after either one.
- [Desktop](./desktop.md) covers the signed-out gate. A guest and VNC frame need a session and a runtime.
- [Desktop on microsandbox](./desktop-msb.md) covers a fresh Free user booting a real guest, the running row, `msb`, and a live noVNC frame. It also says what a plan does and does not unlock.
- [Pay with $KOMP](./billing-komp.md) covers the billing page's wallet UI with its Burner Wallet: a fresh user paying for Personal with real $KOMP on the fork, the burn and treasury split on chain, the plan turning active, too little $KOMP, no gas, an allowance that skips approve, a reorg, the limits a paid user gets on a real desktop, and a production build without the burner.
- [Pay with Card](./billing-card.md) covers a signed `payment.succeeded` webhook turning a signed-in user Personal with the Card badge, and what "Pay with Card" does without Dodo keys.
- [Docs](./docs.md) covers `/docs` and the MCP install heading.
- [Vault](./vault.md) covers `/settings/vault`, `/api/vault`, `maxVaultItems` caps, and `/desktop` `vault_approval`.
- [Idle pause](./idle-pause.md) covers the scheduler stopping the guest VM, then a resume that keeps the disk.
- [Legacy desktop](./legacy-desktop.md) covers a sandbox named `desk-<userId>` that was published on loopback.

## Nightly and prod

Nightly is the Coolify devel environment on the Docker network `kompyutah-nightly`. Prod is the Coolify destination `kompyutah-prod`, on a private network, with no published VNC ports. Drive those from a shell on the host, reached by SSH over the tailnet, plus a signed-in test session. Do not record hostnames, addresses, tokens, or secrets.

The scheduler idle window is `DESKTOP_IDLE_MS` (default `1200000`). A nightly idle-pause drive sets that variable to `1000` on the scheduler only, then restarts the scheduler. Put it back to `1200000` when the drive ends. Host-agent must be `HOST_AGENT_RUNTIME=microsandbox`. New sandboxes bind VNC with `MICROSANDBOX_VNC_BIND` (nightly uses `0.0.0.0`). The stored name is `desktop.sandbox_id`. Resume reuses that disk when it is still on disk. A missing catalog entry and a missing disk log `DESKTOP_FRESH_DISK`.
