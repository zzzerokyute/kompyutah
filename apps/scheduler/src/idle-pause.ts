import { randomUUID } from "node:crypto"

import { parseHostGuestReply } from "@kompyutah/contracts"
import type { DesktopCommand } from "@kompyutah/domain"

export function rejectHostPauseReply(payload: unknown): void {
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>
    const code = typeof record.code === "string" ? record.code : undefined
    const detail =
      typeof record.detail === "string"
        ? record.detail
        : typeof record.message === "string"
          ? record.message
          : undefined
    const failed =
      record.failed === true ||
      (code !== undefined &&
        code.startsWith("MSB_") &&
        !("phase" in record))
    if (failed && code && detail) {
      const error = new Error(detail) as Error & { hostCode: string }
      error.hostCode = code
      throw error
    }
  }
  const reply = parseHostGuestReply(payload)
  if (reply.phase !== "paused") {
    throw new Error(`idle pause reply was ${reply.phase}`)
  }
}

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
    const hostCode =
      error instanceof Error &&
      "hostCode" in error &&
      typeof error.hostCode === "string"
        ? error.hostCode
        : undefined
    console.error(
      JSON.stringify({
        code: "IDLE_PAUSE_FAILED",
        desktopId: input.desktopId,
        sandboxId: input.sandboxId,
        ...(hostCode ? { hostCode } : {}),
        detail,
      })
    )
    return "failed"
  }
}
