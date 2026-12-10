import type { ObservedSandbox } from "@/server/lib/desktop-runtime/types"
import type { DesktopStatus } from "@/server/routes/desktop/model"

export type MemoryReleaseStep = "stop" | "resume-then-stop" | "none"

export function desktopIsIdle(
  lastActiveAt: Date | null,
  now: Date,
  idleMs: number
): boolean {
  if (idleMs <= 0) return false
  if (!lastActiveAt) return true
  return now.getTime() - lastActiveAt.getTime() >= idleMs
}

export function activityTouchesDesktop(
  actor: "agent" | "human" | "system"
): boolean {
  return actor === "agent" || actor === "human"
}

export function memoryReleaseSteps(
  observed: ObservedSandbox
): MemoryReleaseStep {
  if (observed === "running") return "stop"
  if (observed === "paused") return "resume-then-stop"
  if (observed === "crashed") return "stop"
  return "none"
}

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
