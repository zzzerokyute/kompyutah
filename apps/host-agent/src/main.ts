import {
  cmdHostSubject,
  factHostCapacitySubject,
  parseDesktopCommand,
  parseHostGuestRequest,
  rpcHostSubject,
} from "@kompyutah/contracts"
import { connect, StringCodec } from "nats"

import { loadProcessSecrets } from "../../web/server/load-process-secrets"
import { answerGuest } from "./answer"
import { hostCapacity, trackDesktopCommand } from "./capacity"

await loadProcessSecrets()

const sc = StringCodec()

function numberEnv(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw.trim() === "") return fallback
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} is not a number`)
  }
  return value
}

function natsUrl(): string {
  const raw = process.env.NATS_URL?.trim()
  return raw && raw.length > 0 ? raw : "nats://127.0.0.1:4222"
}

function hostIdFromEnv(): string {
  const raw = process.env.HOST_ID?.trim()
  return raw && raw.length > 0 ? raw : "local"
}

const hostId = hostIdFromEnv()
const maxRunning = numberEnv("HOST_MAX_RUNNING", 7)
const heartbeatMs = numberEnv("HOST_HEARTBEAT_MS", 1000)
const running = new Set<string>()
const nc = await connect({ servers: natsUrl() })
const rpcSubject = rpcHostSubject(hostId)
const cmdSubject = cmdHostSubject(hostId)
const capacitySubject = factHostCapacitySubject(hostId)
const rpc = nc.subscribe(rpcSubject)
const commands = nc.subscribe(cmdSubject)
const runtime = process.env.HOST_AGENT_RUNTIME ?? "fake"
console.log(
  JSON.stringify({
    ready: true,
    subject: rpcSubject,
    cmd: cmdSubject,
    runtime,
    hostId,
    maxRunning,
  })
)

let publishing: Promise<void> = Promise.resolve()

function publishCapacity(): Promise<void> {
  publishing = publishing
    .then(async () => {
      const fact = hostCapacity({
        hostId,
        maxRunning,
        running: running.size,
        now: new Date(),
      })
      nc.publish(capacitySubject, sc.encode(JSON.stringify(fact)))
      await nc.flush()
      console.log(
        JSON.stringify({
          capacity: true,
          hostId,
          running: fact.running,
          maxRunning: fact.maxRunning,
        })
      )
    })
    .catch((error: unknown) => {
      const detail = error instanceof Error ? error.message : "capacity failed"
      console.error(JSON.stringify({ capacity: false, detail }))
    })
  return publishing
}

await publishCapacity()
if (heartbeatMs > 0) setInterval(() => void publishCapacity(), heartbeatMs)

void (async () => {
  for await (const message of commands) {
    try {
      const command = parseDesktopCommand(JSON.parse(sc.decode(message.data)))
      trackDesktopCommand(running, command)
      await publishCapacity()
    } catch (error) {
      const detail = error instanceof Error ? error.message : "invalid command"
      console.log(JSON.stringify({ invalid: true, detail }))
    }
  }
})()

for await (const message of rpc) {
  const text = sc.decode(message.data)
  let request
  try {
    request = parseHostGuestRequest(JSON.parse(text))
  } catch (error) {
    const detail = error instanceof Error ? error.message : "invalid request"
    console.log(JSON.stringify({ invalid: true, detail }))
    if (message.reply) message.respond(sc.encode(detail))
    continue
  }
  try {
    const reply = await answerGuest(request)
    console.log(
      JSON.stringify({
        subject: rpcSubject,
        action: request.action,
        desktopId: request.desktopId,
        sandboxId: reply.sandboxId,
        phase: reply.phase,
      })
    )
    if (message.reply) message.respond(sc.encode(JSON.stringify(reply)))
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : "guest request failed"
    console.log(
      JSON.stringify({ failed: true, action: request.action, detail })
    )
    if (message.reply) message.respond(sc.encode(detail))
  }
}
