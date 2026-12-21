import type {
  MemoryReleaseStep,
  ObservedSandbox,
  ReconciledDesktopStatus,
} from "./types"

export function parseMemAvailableMib(meminfo: string): number | null {
  const match = meminfo.match(/^MemAvailable:\s+(\d+)\s+kB$/m)
  if (!match) return null
  const kib = Number(match[1])
  if (!Number.isFinite(kib)) return null
  return Math.floor(kib / 1024)
}

export function admitRunningDesktop(input: {
  alreadyRunning: boolean
  otherLive: number
  cap: number
  memAvailableMib: number | null
  vmMemoryMib: number
  headroomMib: number
}): { ok: true } | { ok: false; message: string } {
  if (input.alreadyRunning) return { ok: true }
  if (input.cap > 0 && input.otherLive >= input.cap) {
    return {
      ok: false,
      message: `This host is already running ${input.cap} desktops. Pause one, then try again.`,
    }
  }
  if (
    input.headroomMib > 0 &&
    input.memAvailableMib !== null &&
    input.memAvailableMib < input.vmMemoryMib + input.headroomMib
  ) {
    const need = input.vmMemoryMib + input.headroomMib
    return {
      ok: false,
      message: `Not enough free memory to start a desktop. Need ${need} MiB free, and ${input.memAvailableMib} MiB is available.`,
    }
  }
  return { ok: true }
}

export function desktopIsIdle(
  lastActiveAt: Date | null,
  now: Date,
  idleMs: number
): boolean {
  if (idleMs <= 0) return false
  if (!lastActiveAt) return true
  return now.getTime() - lastActiveAt.getTime() >= idleMs
}

// The plan's sandboxTimeoutSeconds, shortened (never lengthened) by a
// development override.
export function desktopSessionLimitSeconds(
  planSeconds: number,
  shorterSeconds?: number | null
): number {
  if (
    typeof shorterSeconds === "number" &&
    Number.isFinite(shorterSeconds) &&
    shorterSeconds > 0
  ) {
    return Math.min(planSeconds, shorterSeconds)
  }
  return planSeconds
}

export function desktopSessionEndsAt(
  bootedAt: Date,
  limitSeconds: number
): Date | null {
  if (!Number.isFinite(limitSeconds) || limitSeconds <= 0) return null
  return new Date(bootedAt.getTime() + limitSeconds * 1000)
}

export function desktopSessionExpired(
  sessionEndsAt: Date | null,
  now: Date
): boolean {
  return sessionEndsAt !== null && now.getTime() >= sessionEndsAt.getTime()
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

export function pauseWasRequested(dbStatus: string): boolean {
  return dbStatus === "paused" || dbStatus === "pausing"
}

export const DESKTOP_TRANSITION_GRACE_MS = 60_000

export function transitionGraceExpired(
  updatedAt: Date | null | undefined,
  now: Date,
  graceMs = DESKTOP_TRANSITION_GRACE_MS
): boolean {
  if (!updatedAt) return false
  return now.getTime() - updatedAt.getTime() >= graceMs
}

export function startClaimIsOpen(input: {
  status: string
  updatedAt: Date
  now: Date
  graceMs?: number
}): boolean {
  if (input.status !== "starting") return true
  return transitionGraceExpired(input.updatedAt, input.now, input.graceMs)
}

export function desktopFieldsAfterStop(sandboxId: string): {
  sandboxId: string
  vncUrl: null
  status: "stopped"
  takeoverActive: false
  takeoverByUserId: null
} {
  return {
    sandboxId,
    vncUrl: null,
    status: "stopped",
    takeoverActive: false,
    takeoverByUserId: null,
  }
}

export function snapshotRowAfterDelete(input: {
  configured: boolean
  removed?: boolean
  thrown?: boolean
}): "delete-row" | "keep-row" {
  if (!input.configured) return "delete-row"
  if (input.thrown) return "keep-row"
  if (input.removed === true || input.removed === false) return "delete-row"
  return "keep-row"
}

export function shouldAttachDesktopStream(closed: boolean): boolean {
  return !closed
}

/** Reconcile only reads the runtime. Idle pause is the path that stops a VM. */
export function shouldStopDuringReconcile(
  _observed: ObservedSandbox | null,
  _runtimeKind: string
): boolean {
  return false
}

export function reconcileDesktopStatus(input: {
  dbStatus: string
  hasSandboxId: boolean
  observed: ObservedSandbox | null
  updatedAt?: Date | null
  now?: Date
  graceMs?: number
}): { status: ReconciledDesktopStatus; clearVnc: boolean } {
  const now = input.now ?? new Date()
  const graceExpired = transitionGraceExpired(
    input.updatedAt,
    now,
    input.graceMs
  )

  if (!input.hasSandboxId) {
    if (input.dbStatus === "starting" && !graceExpired) {
      return { status: "starting", clearVnc: true }
    }
    if (
      input.dbStatus === "running" ||
      input.dbStatus === "paused" ||
      input.dbStatus === "pausing" ||
      input.dbStatus === "starting"
    ) {
      return { status: "error", clearVnc: true }
    }
    if (input.dbStatus === "error") return { status: "error", clearVnc: true }
    return { status: "stopped", clearVnc: true }
  }

  const observed = input.observed ?? "missing"
  if (observed === "running") {
    if (input.dbStatus === "pausing" && !graceExpired) {
      return { status: "pausing", clearVnc: true }
    }
    return { status: "running", clearVnc: false }
  }
  if (observed === "paused" || observed === "stopped") {
    return { status: "paused", clearVnc: true }
  }
  if (observed === "crashed" && pauseWasRequested(input.dbStatus)) {
    return { status: "paused", clearVnc: true }
  }
  return { status: "error", clearVnc: true }
}
