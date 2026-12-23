import { DesktopRuntimeError } from "./types"

export const KILL_STOP_TIMEOUT_MS = 30_000
export const PAUSE_STOP_TIMEOUT_MS = 30_000

const FILESYSTEM_UNSUPPORTED =
  "Microsandbox cannot save a filesystem-only checkpoint. Save a full checkpoint instead."

export type CapturedCheckpoint = {
  scope?: string
  reference?: string
  id?: string
  digest?: string
  name?: string | null
  remove?: () => Promise<unknown>
  destroy?: () => Promise<unknown>
}

export type CapturedSnapshot = {
  checkpoint: CapturedCheckpoint
}

export async function replaceDesktopSandbox<
  T extends { sandboxId: string },
>(input: {
  previousSandboxId: string | null
  restore: () => Promise<T>
  commit: (created: T) => Promise<void>
  removePrevious: (sandboxId: string) => Promise<void>
}): Promise<T> {
  const created = await input.restore()
  await input.commit(created)
  if (
    input.previousSandboxId &&
    input.previousSandboxId !== created.sandboxId
  ) {
    try {
      await input.removePrevious(input.previousSandboxId)
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : "remove previous sandbox failed"
      const hostCode =
        error instanceof Error &&
        "code" in error &&
        typeof error.code === "string"
          ? error.code
          : undefined
      console.error(
        JSON.stringify({
          code: "RESTORE_PREVIOUS_SANDBOX_KEPT",
          sandboxId: input.previousSandboxId,
          ...(hostCode ? { hostCode } : {}),
          detail,
        })
      )
    }
  }
  return created
}

type RestoreChain = {
  name(name: string): RestoreChain
  portBind(bind: string, hostPort: number, guestPort: number): RestoreChain
  cpus(count: number): RestoreChain
  memory(mib: number): RestoreChain
  restore(): Promise<{ detach(): Promise<void> }>
}

export async function bindRestoredSandbox(input: {
  snapshotId: string
  name: string
  bind: string
  port: number
  cpus: number
  memoryMib: number
  open: (snapshotId: string) => RestoreChain
}): Promise<void> {
  const restored = await input
    .open(input.snapshotId)
    .name(input.name)
    .portBind(input.bind, input.port, 6080)
    .cpus(input.cpus)
    .memory(input.memoryMib)
    .restore()
  await restored.detach()
}

function snapshotIdOf(checkpoint: CapturedCheckpoint): string {
  const snapshotId =
    checkpoint.reference ||
    checkpoint.id ||
    checkpoint.name ||
    checkpoint.digest
  if (!snapshotId) {
    throw new DesktopRuntimeError(
      "Microsandbox snapshot did not return an id",
      502,
      "MSB_SNAPSHOT_FAILED"
    )
  }
  return snapshotId
}

export function applyCheckpointMode<T extends { full(): T }>(
  options: T,
  mode: "full" | "filesystem"
): T {
  return mode === "full" ? options.full() : options
}

export async function removeSnapshotAndGroup(input: {
  snapshotId: string
  getCheckpoint: (id: string) => Promise<{ group: string | null }>
  removeCheckpoint: (id: string) => Promise<void>
  getGroup: (name: string) => Promise<{ remove: () => Promise<unknown> }>
  missing: (error: unknown) => boolean
}): Promise<boolean> {
  let groupName: string | null = null
  let removed = false
  try {
    const checkpoint = await input.getCheckpoint(input.snapshotId)
    groupName = checkpoint.group
    await input.removeCheckpoint(input.snapshotId)
    removed = true
  } catch (error) {
    if (!input.missing(error)) throw error
  }
  const group = groupName && groupName.length > 0 ? groupName : input.snapshotId
  try {
    const history = await input.getGroup(group)
    await history.remove()
    removed = true
  } catch (error) {
    if (!input.missing(error)) throw error
  }
  return removed
}

export async function captureMicrosandboxCheckpoint(
  capture: () => Promise<CapturedSnapshot>,
  mode: "full" | "filesystem"
): Promise<{ snapshotId: string }> {
  const captured = await capture()

  const checkpoint = captured.checkpoint
  if (mode === "filesystem" && checkpoint.scope !== "disk") {
    await checkpoint.remove?.().catch(() => undefined)
    await checkpoint.destroy?.().catch(() => undefined)
    throw new DesktopRuntimeError(
      FILESYSTEM_UNSUPPORTED,
      502,
      "MSB_FILESYSTEM_SNAPSHOT_UNSUPPORTED"
    )
  }
  return { snapshotId: snapshotIdOf(checkpoint) }
}

export async function stopSandboxBounded(sandbox: {
  status: () => Promise<string>
  resume: () => Promise<void>
  stopWithTimeout: (timeoutMs: number) => Promise<void>
  killWithTimeout: (timeoutMs: number) => Promise<void>
}): Promise<void> {
  let status = await sandbox.status()
  if (status === "paused") {
    await sandbox.resume()
    status = await sandbox.status()
  }
  if (status === "stopped" || status === "created") return
  try {
    await sandbox.stopWithTimeout(KILL_STOP_TIMEOUT_MS)
  } catch {
    await sandbox.killWithTimeout(KILL_STOP_TIMEOUT_MS)
  }
}

function sandboxHasStopped(status: string): boolean {
  return status === "stopped" || status === "crashed" || status === "created"
}

export async function waitUntilSandboxStopped(input: {
  requestStop: () => Promise<void>
  stopWithTimeout: (timeoutMs: number) => Promise<void>
  status: () => Promise<string>
  timeoutMs?: number
  pollMs?: number
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}): Promise<void> {
  const timeoutMs = input.timeoutMs ?? PAUSE_STOP_TIMEOUT_MS
  const pollMs = input.pollMs ?? 500
  const sleep =
    input.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  const now = input.now ?? Date.now
  await input.requestStop()
  const deadline = now() + timeoutMs
  try {
    await input.stopWithTimeout(Math.max(0, deadline - now()))
  } catch {
    // A timeout while the guest is still draining is not a finished stop.
  }
  for (;;) {
    const status = await input.status()
    if (sandboxHasStopped(status)) return
    if (now() >= deadline) {
      throw new DesktopRuntimeError(
        `Desktop stayed ${status} after stop`,
        502,
        "MSB_STOP_TIMEOUT"
      )
    }
    const remaining = deadline - now()
    await sleep(Math.min(pollMs, Math.max(0, remaining)))
  }
}
