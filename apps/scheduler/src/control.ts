import { cmdHostSubject, parseDesktopCommand } from "@kompyutah/contracts"
import { connect, StringCodec } from "nats"

import { loadProcessSecrets } from "../../../server/load-process-secrets"

await loadProcessSecrets()

const LOCAL_HOST_ID = "local"
const sc = StringCodec()

function natsUrl(): string {
  const raw = process.env.NATS_URL?.trim()
  return raw && raw.length > 0 ? raw : "nats://127.0.0.1:4222"
}

const nc = await connect({ servers: natsUrl() })
const subject = cmdHostSubject(LOCAL_HOST_ID)
const subscription = nc.subscribe(subject)
await nc.flush()
console.log(JSON.stringify({ ready: true, subject }))

for await (const message of subscription) {
  try {
    const command = parseDesktopCommand(JSON.parse(sc.decode(message.data)))
    console.log(
      JSON.stringify({
        recorded: true,
        action: command.action,
        desktopId: command.desktopId,
        commandId: command.commandId,
      })
    )
  } catch (error) {
    const detail = error instanceof Error ? error.message : "invalid command"
    console.log(JSON.stringify({ recorded: false, detail }))
  }
}
