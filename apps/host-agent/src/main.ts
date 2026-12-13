import { parseHostGuestRequest, rpcHostSubject } from "@kompyutah/contracts"
import { connect, StringCodec } from "nats"

import { loadProcessSecrets } from "../../../server/load-process-secrets"
import { answerGuest } from "./answer"

await loadProcessSecrets()

const LOCAL_HOST_ID = "local"
const sc = StringCodec()

function natsUrl(): string {
  const raw = process.env.NATS_URL?.trim()
  return raw && raw.length > 0 ? raw : "nats://127.0.0.1:4222"
}

const nc = await connect({ servers: natsUrl() })
const subject = rpcHostSubject(LOCAL_HOST_ID)
const subscription = nc.subscribe(subject)
const runtime = process.env.HOST_AGENT_RUNTIME ?? "fake"
console.log(JSON.stringify({ ready: true, subject, runtime }))

for await (const message of subscription) {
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
        subject,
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
