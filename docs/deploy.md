# Deploy

Each process is its own image. Build from the repository root.

| Service    | Dockerfile                   | Listen            |
| ---------- | ---------------------------- | ----------------- |
| web        | `apps/web/Dockerfile`        | 3000              |
| realtime   | `apps/realtime/Dockerfile`   | 3001              |
| host-agent | `apps/host-agent/Dockerfile` | 3010 (`/healthz`) |
| scheduler  | `apps/scheduler/Dockerfile`  | 3011 (`/healthz`) |
| vault      | `apps/vault/Dockerfile`      | 3012 (`/healthz`) |

`docker build -f apps/<name>/Dockerfile .`

Publish 3000 for the web app and 3001 for realtime. Do not publish 3010, 3011, 3012, or 20000–20999. Those ports stay on the internal Docker network. realtime and the web VNC proxy still call `authorizeVncProxy` before they dial a desktop.

Put web, realtime, host-agent, scheduler, and vault on one internal network with Postgres and NATS. `compose.apps.yaml` is that layout for a local run. Its vault service is off unless you pass `--profile vault`.

## Env names

Every process reads `DATABASE_URL`, `BETTER_AUTH_URL`, and `BETTER_AUTH_SECRET` at boot. Set `NATS_URL` when NATS is not on `127.0.0.1:4222`.

Web and realtime also read `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_REALTIME_URL`. Better Auth rejects an `http` app origin that is not loopback, so a public deploy uses `https` for `NEXT_PUBLIC_APP_URL`. `compose.apps.yaml` uses `http://127.0.0.1:3000` because that file publishes the web port on the host.

realtime reads `REALTIME_VNC`. `dial` is the default and opens the guest websocket. `fake` finishes the handshake, sends one canned frame, and closes. Use `fake` only with the fake host-agent. `compose.apps.yaml` sets `REALTIME_VNC=fake` because that file sets `HOST_AGENT_RUNTIME=fake`. A deploy that runs microsandbox leaves `REALTIME_VNC` unset or sets `dial`.

host-agent also reads `HOST_ID`, `HOST_AGENT_RUNTIME` (`fake` or `microsandbox`), `HOST_MAX_RUNNING`, `HOST_HEARTBEAT_MS`, `HEALTH_PORT`, `MICROSANDBOX_VNC_HOST`, `MICROSANDBOX_VNC_BIND`, `MICROSANDBOX_DESKTOP_IMAGE`, `MICROSANDBOX_DESKTOP_MEMORY_MIB`, and `MICROSANDBOX_DESKTOP_CPUS`.

`MICROSANDBOX_VNC_BIND` is the address the guest VNC sockets bind. `MICROSANDBOX_VNC_HOST` is the name other containers dial. Local dev leaves both at `127.0.0.1`. On the internal network set `MICROSANDBOX_VNC_BIND` to `0.0.0.0` and `MICROSANDBOX_VNC_HOST` to the host-agent service name. host-agent publishes that name on its capacity fact. The scheduler writes it to `host.vnc_host`. realtime and the web proxy dial `vncHost:vncPort`.

scheduler also reads `HEALTH_PORT`, `DESKTOP_IDLE_MS` (default `1200000`, `0` turns idle pause off), `DESKTOP_RECONCILE_MS`, and `HOST_CAPACITY_HEARTBEAT_MS`.

Idle pause sends `ensure-paused` as a NATS request to `rpc.host.local`, with `sandboxId` set to `desktop.sandbox_id`. host-agent stops that sandbox and keeps its disk. Guest memory is not kept, so open tabs and processes are gone on resume. That is expected. The scheduler sets the row to `paused` and clears `vnc_url` only after the reply phase is `paused`. A failed reply leaves the row `running` and logs `IDLE_PAUSE_FAILED`. This path does not send `ensure-stopped`, which deletes the sandbox.

`NATS_URL` may include a token or a user and password. That is the NATS auth. The process logs the host only. Vault is read when `VAULT_ADDR` is set (`VAULT_TOKEN` for the local dev server). Snapshot bytes go to RustFS.

Web reads `PAYMENT_SERVICE_URL` and `PAYMENT_SERVICE_TOKEN` for billing. Both empty means billing is off: every user and organization is on Free, and billing settings say billing is not set up. The web server is the only caller of the payment service. Put the service on the internal network and do not publish it. The token is the service's `PAYMENT_SERVICE_TOKEN`, at least 32 characters. Point the service's card return URL at `https://<app>/settings/billing`: the page polls the summary route after a checkout and never grants a plan from the redirect. Entitlements are cached in the web process for 60 seconds per reference set. When the service is down the last known answer is served, and with none the answer is Free.

The web image build also takes `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, and `NEXT_PUBLIC_POSTHOG_UI_HOST`. They are inlined into the client bundle. An empty key leaves analytics off. `startPostHog` and `proxy` still do not pass `NEXT_PUBLIC_POSTHOG_UI_HOST` into the client config.

The web image build also takes `NEXT_PUBLIC_ROBINHOOD_RPC_URL` and `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` for Pay with $KOMP. An empty RPC URL uses viem's default Robinhood Chain RPC. An empty project ID leaves WalletConnect out of the wallet list; browser wallets and Coinbase Wallet still work. `NEXT_PUBLIC_KOMP_BURNER` has no effect in a production build.

Coolify nightly is the devel environment on the network `kompyutah-nightly`. Coolify prod is the destination `kompyutah-prod`, on a private network, and does not publish VNC ports. Set `MICROSANDBOX_VNC_BIND=0.0.0.0` there so realtime can dial the guest. Do not publish ports 20000–20999.

Set `VNC_PROXY_HOSTS` on both web and realtime to the exact comma-separated private listener addresses registered by the host agents. It defaults to `127.0.0.1` for local runs. Use only operator-controlled addresses and reserve TCP 20000–20999 exclusively for desktop listeners. The proxy rejects other addresses and ports before dialing. For a native jailed supervisor, bind only to its private interface, never to all host interfaces. Use `REALTIME_VNC=dial` for a live guest.

## Vault service

`apps/vault` stores env secrets, website logins, and agent wallets. Web and host-agent call it. Do not publish port 3012.

| Name                                       | Processes              | Value                                                                |
| ------------------------------------------ | ---------------------- | -------------------------------------------------------------------- |
| `VAULT_SERVICE_URL`                        | web, host-agent        | `http://vault:3012` on the internal network                          |
| `VAULT_SERVICE_TOKEN`                      | web, host-agent, vault | One shared value, at least 32 characters                             |
| `VAULT_MASTER_KEY`                         | vault only             | `openssl rand -base64 32`. Keep a copy                               |
| `VAULT_KEY_RING`                           | vault only             | Optional. JSON map of older key ids to older keys                    |
| `VAULT_TRANSIT_KEY`, `VAULT_TRANSIT_MOUNT` | vault only             | Optional. Uses HashiCorp Vault Transit instead of `VAULT_MASTER_KEY` |

Set `VAULT_MASTER_KEY` and `VAULT_KEY_RING` on the vault container only, not in a shared env file. The secrets loader drops both names in every other process, whether they come from the environment, `.env`, or the HashiCorp Vault secret, but the operating system still shows a container's original environment. In Transit mode give the vault process its own `VAULT_TOKEN`, because a token that can use the Transit key can decrypt.

The vault process does not start without a master key or a Transit key. The other processes keep running and report vault features as unavailable. In local dev, `scripts/dev-with-host-agent.sh` does the same and never makes a key for you.

To run it with `compose.apps.yaml`, export `VAULT_SERVICE_TOKEN` and `VAULT_MASTER_KEY`, pass `--profile vault`, and add `VAULT_SERVICE_URL` and `VAULT_SERVICE_TOKEN` to the web and host-agent services in an override file. The base file leaves them out, so a run without the profile has no vault settings.

### Output redaction

When a command runs with vault env secrets, host-agent replaces the secrets in stdout and stderr before the agent sees them. This is a backstop. A command that can read a secret can also encode it in a way nothing will recognize, so approve only commands you trust with the secret.

Covered forms: the value itself, backslash escapes (JSON, `printf %q`, `export -p`), URL encoding, base64 and base64url at any offset with or without line wraps, and hex in either case, plain or separated, including `xxd`, `hexdump`, and `od -x` or `od -t x1` dumps. A dump line that holds any byte of a secret is replaced whole. Each form also matches when the command added a trailing newline.

Not covered: octal and character dumps (`od`, `od -c`), reversed, split, compressed, or encrypted values, and one encoding inside another.

Secrets shorter than 4 bytes are never redacted. Secrets of 4 to 7 bytes are redacted as plain, escaped, URL-encoded, unwrapped hex, or stand-alone base64 text only, because shorter patterns would match ordinary output. Use secrets of 8 bytes or more.

## host-agent devices

The microsandbox runtime needs `/dev/kvm` and a volume mounted at `/var/lib/microsandbox`. Set `MSB_HOME` to that path. The fake runtime does not need the device.

`apps/scheduler/src/prove-vnc-host.ts` reads `host.vnc_host` and opens a TCP connection to that name on port 3010. With `compose.apps.yaml` that name is `host-agent`.

## Logs and alerts

Each Node process writes structured JSON to stdout. Set `LOG_DIR` to also write daily files `app-YYYY-MM-DD.log` and `error-YYYY-MM-DD.log`. Bind-mount `/var/log/kompyutah/<prod|nightly>/<service>` to `/app/logs` and set `LOG_DIR=/app/logs`. `LOG_LEVEL` defaults to `info`. `LOG_RETENTION_DAYS` defaults to `14d`. If `LOG_DIR` is unset or unwritable, the process keeps running on stdout only.

Optional Discord webhooks: `DISCORD_WEBHOOK_OPS`, `DISCORD_WEBHOOK_DEV`, and `DISCORD_WEBHOOK_SECURITY`. Role pings use `DISCORD_PING_DEV_ROLE_ID` and `DISCORD_PING_OPS_ROLE_ID`. `APP_ENV` is `nightly`, `prod`, or `dev`. Empty webhook values disable alerts.

## Health

host-agent and scheduler serve `GET /healthz` on `HEALTH_PORT` (3010 and 3011). realtime serves `GET /healthz` on its listen port. Each Dockerfile has a `HEALTHCHECK` for that URL. The web image checks `GET /`.
