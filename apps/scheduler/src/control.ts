import { natsConnectOptions, parseDesktopCommand } from "@kompyutah/contracts"
import { connect, StringCodec } from "nats"

import { loadProcessSecrets } from "../../web/server/load-process-secrets"

await loadProcessSecrets()

const sc = StringCodec()

const nc = await connect(natsConnectOptions())
const subject = "cmd.host.>"
const subscription = nc.subscribe(subject)
await nc.flush()
console.log(JSON.stringify({ ready: true, subject }))

for await (const message of subscription) {
  const hostId = message.subject.startsWith("cmd.host.")
    ? message.subject.slice("cmd.host.".length)
    : ""
  try {
    const command = parseDesktopCommand(JSON.parse(sc.decode(message.data)))
    console.log(
      JSON.stringify({
        recorded: true,
        hostId,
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
