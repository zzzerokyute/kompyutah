import type { DesktopStatus } from "@/server/routes/desktop/model"
import type { ObservedSandbox } from "@/server/lib/desktop-runtime/types"

export function reconcileDesktopStatus(input: {
  dbStatus: string
  hasSandboxId: boolean
  observed: ObservedSandbox | null
}): { status: DesktopStatus; clearVnc: boolean } {
  if (!input.hasSandboxId) {
    if (
      input.dbStatus === "running" ||
      input.dbStatus === "paused" ||
      input.dbStatus === "starting"
    ) {
      return { status: "error", clearVnc: true }
    }
    if (input.dbStatus === "error") return { status: "error", clearVnc: true }
    return { status: "stopped", clearVnc: true }
  }

  const observed = input.observed ?? "missing"
  if (observed === "running") return { status: "running", clearVnc: false }
  if (observed === "paused" || observed === "stopped") {
    return { status: "paused", clearVnc: true }
  }
  return { status: "error", clearVnc: true }
}
