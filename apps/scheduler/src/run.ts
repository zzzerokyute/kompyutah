import { createServer } from "node:http"

import { natsConnectOptions, rpcHostSubject } from "@kompyutah/contracts"
import { createLockClient } from "@kompyutah/db"
import type { DesktopCommand, HostCapacity } from "@kompyutah/domain"
import { connect, StringCodec } from "nats"

import { DESKTOP_IDLE_MS_DEFAULT } from "@kompyutah/desktop"
import {
  bootObservability,
  createHostHeartbeatAlerter,
} from "@kompyutah/observability"
import {
  freshHostIds,
  HOST_CAPACITY_HEARTBEAT_MS,
  watchHostCapacity,
} from "./place"
import { rejectHostPauseReply } from "./idle-pause"
import { tickScheduler } from "./tick"

const LOCAL_HOST_ID = "local"
const sc = StringCodec()
const { logger, notifier } = bootObservability("scheduler")
const hostHeartbeats = createHostHeartbeatAlerter()

function numberEnv(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw.trim() === "") return fallback
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} is not a number`)
  }
  return value
}

const lockClient = createLockClient()
await lockClient.connect()
const nc = await connect(natsConnectOptions())
const capacities = new Map<string, HostCapacity>()
const heartbeatMs = numberEnv(
  "HOST_CAPACITY_HEARTBEAT_MS",
  HOST_CAPACITY_HEARTBEAT_MS
)
watchHostCapacity(nc, capacities)
const subject = rpcHostSubject(LOCAL_HOST_ID)

async function publish(command: DesktopCommand): Promise<void> {
  const message = await nc.request(
    subject,
    sc.encode(JSON.stringify(command)),
    { timeout: 120_000 }
  )
  const payload = JSON.parse(sc.decode(message.data)) as unknown
  if (command.action === "ensure-paused") rejectHostPauseReply(payload)
}

let ticking = false

async function tick(): Promise<void> {
  if (ticking) return
  ticking = true
  try {
    const now = new Date()
    const result = await tickScheduler({
      lockClient,
      idleMs: numberEnv("DESKTOP_IDLE_MS", DESKTOP_IDLE_MS_DEFAULT),
      now,
      publish,
    })
    const hosts = freshHostIds(capacities.values(), now, heartbeatMs)
    for (const next of hostHeartbeats.note({
      knownIds: [...capacities.keys()],
      freshIds: hosts,
    })) {
      logger.warn(next.summary, { event: next.event })
      void notifier.notify({
        level: next.event === "host.recovered" ? "IMPORTANT" : "WARNING",
        event: next.event,
        summary: next.summary,
        fingerprint: next.fingerprint,
      })
    }
    console.log(
      JSON.stringify({
        tick: true,
        locked: result.locked,
        paused: result.paused,
        sessionLimited: result.sessionLimited,
        subject,
        hosts,
      })
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : "tick failed"
    logger.error("scheduler tick failed", { error })
    void notifier.notify({
      level: "ERROR",
      event: "scheduler.tick",
      summary: message,
      fingerprint: "scheduler.tick",
    })
    console.error(JSON.stringify({ tick: false, message }))
  } finally {
    ticking = false
  }
}

const healthPort = numberEnv("HEALTH_PORT", 3011)
createServer((req, res) => {
  if ((req.url ?? "").split("?")[0] === "/healthz") {
    res.writeHead(200, { "content-type": "text/plain" })
    res.end("ok")
    return
  }
  res.writeHead(404)
  res.end()
}).listen(healthPort, "0.0.0.0")

await tick()
const every = numberEnv("DESKTOP_RECONCILE_MS", 60_000)
const timer = every > 0 ? setInterval(() => void tick(), every) : undefined

async function shutdown(): Promise<void> {
  if (timer !== undefined) clearInterval(timer)
  await lockClient.end()
  await nc.close()
}

process.on("SIGINT", () => {
  void shutdown().then(() => process.exit(0))
})
process.on("SIGTERM", () => {
  void shutdown().then(() => process.exit(0))
})

if (every === 0) {
  await new Promise(() => {})
}
