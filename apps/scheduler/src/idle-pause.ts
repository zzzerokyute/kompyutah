import { randomUUID } from "node:crypto"

import type { DesktopCommand } from "@kompyutah/domain"

export async function pauseIdleDesktop(input: {
  desktopId: string
  sandboxId: string | null
  publish: (command: DesktopCommand) => Promise<void>
}): Promise<"paused" | "failed"> {
  if (!input.sandboxId) {
    console.error(
      JSON.stringify({
        code: "IDLE_PAUSE_FAILED",
        desktopId: input.desktopId,
        detail: "desktop has no sandbox_id",
      })
    )
    return "failed"
  }
  try {
    await input.publish({
      commandId: randomUUID(),
      desktopId: input.desktopId,
      sandboxId: input.sandboxId,
      action: "ensure-paused",
    })
    return "paused"
  } catch (error) {
    const detail = error instanceof Error ? error.message : "pause failed"
    console.error(
      JSON.stringify({
        code: "IDLE_PAUSE_FAILED",
        desktopId: input.desktopId,
        sandboxId: input.sandboxId,
        detail,
      })
    )
    return "failed"
  }
}
