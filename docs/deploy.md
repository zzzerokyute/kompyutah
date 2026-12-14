# Deploy

Each process is its own image. Build from the repository root.

| Service    | Dockerfile                   | Listen            |
| ---------- | ---------------------------- | ----------------- |
| web        | `apps/web/Dockerfile`        | 3000              |
| realtime   | `apps/realtime/Dockerfile`   | 3001              |
| host-agent | `apps/host-agent/Dockerfile` | 3010 (`/healthz`) |
| scheduler  | `apps/scheduler/Dockerfile`  | 3011 (`/healthz`) |

`docker build -f apps/<name>/Dockerfile .`

Publish 3000 for the web app and 3001 for realtime. Do not publish 3010, 3011, or 20000–20999. Those ports stay on the internal Docker network. realtime and the web VNC proxy still call `authorizeVncProxy` before they dial a desktop.

Put web, realtime, host-agent, and scheduler on one internal network with Postgres and NATS. `compose.apps.yaml` is that layout for a local run.

## Env names

Every process reads `DATABASE_URL`, `BETTER_AUTH_URL`, and `BETTER_AUTH_SECRET` at boot. Set `NATS_URL` when NATS is not on `127.0.0.1:4222`.

Web and realtime also read `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_REALTIME_URL`. Better Auth rejects an `http` app origin that is not loopback, so a public deploy uses `https` for `NEXT_PUBLIC_APP_URL`. `compose.apps.yaml` uses `http://127.0.0.1:3000` because that file publishes the web port on the host.

realtime reads `REALTIME_VNC`. `dial` is the default and opens the guest websocket. `fake` finishes the handshake, sends one canned frame, and closes. Use `fake` only with the fake host-agent. `compose.apps.yaml` sets `REALTIME_VNC=fake` because that file sets `HOST_AGENT_RUNTIME=fake`. A deploy that runs microsandbox leaves `REALTIME_VNC` unset or sets `dial`.

host-agent also reads `HOST_ID`, `HOST_AGENT_RUNTIME` (`fake` or `microsandbox`), `HOST_MAX_RUNNING`, `HOST_HEARTBEAT_MS`, `HEALTH_PORT`, `MICROSANDBOX_VNC_HOST`, `MICROSANDBOX_VNC_BIND`, `MICROSANDBOX_DESKTOP_IMAGE`, `MICROSANDBOX_DESKTOP_MEMORY_MIB`, and `MICROSANDBOX_DESKTOP_CPUS`.

`MICROSANDBOX_VNC_BIND` is the address the guest VNC sockets bind. `MICROSANDBOX_VNC_HOST` is the name other containers dial. Local dev leaves both at `127.0.0.1`. On the internal network set `MICROSANDBOX_VNC_BIND` to `0.0.0.0` and `MICROSANDBOX_VNC_HOST` to the host-agent service name. host-agent publishes that name on its capacity fact. The scheduler writes it to `host.vnc_host`. realtime and the web proxy dial `vncHost:vncPort`.

scheduler also reads `HEALTH_PORT`, `DESKTOP_IDLE_MS`, `DESKTOP_RECONCILE_MS`, and `HOST_CAPACITY_HEARTBEAT_MS`.

## host-agent devices

The microsandbox runtime needs `/dev/kvm` and a volume mounted at `/var/lib/microsandbox`. Set `MSB_HOME` to that path. The fake runtime does not need the device.

`apps/scheduler/src/prove-vnc-host.ts` reads `host.vnc_host` and opens a TCP connection to that name on port 3010. With `compose.apps.yaml` that name is `host-agent`.

## Health

host-agent and scheduler serve `GET /healthz` on `HEALTH_PORT` (3010 and 3011). realtime serves `GET /healthz` on its listen port. Each Dockerfile has a `HEALTHCHECK` for that URL. The web image checks `GET /`.
