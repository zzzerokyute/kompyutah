# E2B Embed

This directory is the official two-file Embed stack from `e2b-dev/runtime`, pinned by `UPSTREAM_SHA`. Refresh it with `scripts/fetch-e2b-embed.sh`.

Embed needs a Linux host with `/dev/kvm`. Docker Desktop on macOS cannot provide that device, and the API listens on port 3000, which this app already uses. Run the stack inside a Linux VM. On Apple silicon that is a Lima VM with nested virtualization, which needs an M3 or newer and macOS 15 or newer. The app uses this stack only when `DESKTOP_RUNTIME=e2b`. The default is `microsandbox`, which ignores `E2B_API_URL`. Forward the guest's port 3000 to host port 13000 and port 3002 to host port 13002. Set `E2B_API_URL=http://127.0.0.1:13000` and `E2B_SANDBOX_URL=http://127.0.0.1:13002`. Copy `E2B_API_KEY` from the `ready` service file `/run/e2b/sdk.env` (`docker compose exec ready cat /run/e2b/sdk.env`). `isE2BConfigured` stays false until both `E2B_API_URL` and `E2B_API_KEY` are set.

```bash
cd infra/e2b
docker compose up -d --wait
```

The app's Postgres in the root `compose.yaml` is a different database. Do not merge these files.
