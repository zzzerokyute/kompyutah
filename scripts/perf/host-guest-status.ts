import { connect, StringCodec } from "nats"

import {
  parseHostGuestReply,
  parseHostGuestRequest,
  rpcHostSubject,
} from "@kompyutah/contracts"

import { answerFake } from "../../apps/host-agent/src/fake"

const samples = 20
const desktopId = `perf-${crypto.randomUUID()}`
const subject = rpcHostSubject("local")
const sc = StringCodec()
const url = process.env.NATS_URL?.trim() || "nats://127.0.0.1:4222"

const server = await connect({ servers: url })
const client = await connect({ servers: url })
const subscription = server.subscribe(subject)
const serve = (async () => {
  for await (const message of subscription) {
    try {
      const request = parseHostGuestRequest(JSON.parse(sc.decode(message.data)))
      const reply = answerFake(request)
      if (message.reply) message.respond(sc.encode(JSON.stringify(reply)))
    } catch (error) {
      const detail = error instanceof Error ? error.message : "invalid request"
      if (message.reply) message.respond(sc.encode(detail))
    }
  }
})()
await server.flush()

await client.request(
  subject,
  sc.encode(
    JSON.stringify({
      commandId: "warmup",
      desktopId,
      action: "ensure-running",
    })
  ),
  { timeout: 2000 }
)

const times: number[] = []
let errors = 0
const expectedSandboxId = `fake-${desktopId}`

for (let i = 0; i < samples; i++) {
  const start = process.hrtime.bigint()
  try {
    const message = await client.request(
      subject,
      sc.encode(
        JSON.stringify({
          commandId: `status-${i}`,
          desktopId,
          action: "status",
        })
      ),
      { timeout: 2000 }
    )
    const reply = parseHostGuestReply(JSON.parse(sc.decode(message.data)))
    const ms = Number(process.hrtime.bigint() - start) / 1e6
    if (reply.phase !== "running" || reply.sandboxId !== expectedSandboxId) {
      errors += 1
    } else {
      times.push(ms)
    }
  } catch {
    errors += 1
  }
}

await subscription.drain()
await serve
await server.close()
await client.close()

const sorted = [...times].sort((a, b) => a - b)
const p50 = sorted[Math.floor(sorted.length / 2)]
const report = {
  label: "host-guest-status",
  samples,
  errors,
  parsed: times.length,
  p50Ms: p50 === undefined ? null : Number(p50.toFixed(4)),
  minMs: sorted[0] === undefined ? null : Number(sorted[0].toFixed(4)),
  maxMs:
    sorted[sorted.length - 1] === undefined
      ? null
      : Number(sorted[sorted.length - 1].toFixed(4)),
}
console.log(JSON.stringify(report))
if (errors !== 0 || p50 === undefined || p50 > 50) {
  process.exit(1)
}
