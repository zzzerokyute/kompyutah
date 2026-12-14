import { natsConnectOptions, parseDesktopCommand } from "@kompyutah/contracts"
import { connect, StringCodec } from "nats"

import { loadProcessSecrets } from "@kompyutah/secrets"

// Answers rpc.host.> with canned replies, including a fixed VNC port.
// Never start this next to a real host-agent. The flag is the only guard.
if (process.env.SCHEDULER_CONTROL_TEST !== "1") {
  console.error(
    JSON.stringify({
      code: "SCHEDULER_CONTROL_REFUSED",
      detail: "set SCHEDULER_CONTROL_TEST=1 to run this test helper",
    })
  )
  process.exit(1)
}

await loadProcessSecrets()

const sc = StringCodec()

const nc = await connect(natsConnectOptions())
const subject = "rpc.host.>"
const subscription = nc.subscribe(subject)
await nc.flush()
console.log(JSON.stringify({ ready: true, subject }))

for await (const message of subscription) {
  const hostId = message.subject.startsWith("rpc.host.")
    ? message.subject.slice("rpc.host.".length)
    : ""
  try {
    const command = parseDesktopCommand(JSON.parse(sc.decode(message.data)))
    console.log(
      JSON.stringify({
        recorded: true,
        hostId,
        action: command.action,
        desktopId: command.desktopId,
        sandboxId: command.sandboxId ?? null,
        commandId: command.commandId,
      })
    )
    if (message.reply) {
      message.respond(
        sc.encode(
          JSON.stringify({
            sandboxId: command.sandboxId ?? command.desktopId,
            phase: command.action === "ensure-paused" ? "paused" : "running",
            ...(command.action === "ensure-running" ? { vncPort: 20000 } : {}),
          })
        )
      )
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : "invalid command"
    console.log(JSON.stringify({ recorded: false, detail }))
  }
}
