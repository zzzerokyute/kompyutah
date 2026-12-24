import type {
  DesktopCommand,
  HostCapacity,
  HostGuestReply,
  IdleGuestPhase,
  HostGuestRequest,
} from "@kompyutah/domain"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function requireRecord(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error("payload is not an object")
  }
  return value
}

function requireString(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  if (typeof value !== "string") {
    throw new Error(`${key} is missing`)
  }
  return value
}

function requireFiniteNumber(
  record: Record<string, unknown>,
  key: string
): number {
  const value = record[key]
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${key} is missing`)
  }
  return value
}

function isDesktopAction(value: unknown): value is DesktopCommand["action"] {
  return (
    value === "ensure-running" ||
    value === "ensure-paused" ||
    value === "ensure-stopped" ||
    value === "capture-snapshot"
  )
}

export function parseDesktopCommand(value: unknown): DesktopCommand {
  const record = requireRecord(value)
  const commandId = requireString(record, "commandId")
  const desktopId = requireString(record, "desktopId")
  if (!isDesktopAction(record.action)) {
    throw new Error("unknown action")
  }
  const command: DesktopCommand = {
    commandId,
    desktopId,
    action: record.action,
    ...optionalSandboxId(record),
  }
  if (!("snapshotId" in record) || record.snapshotId === undefined) {
    return command
  }
  if (typeof record.snapshotId !== "string") {
    throw new Error("snapshotId is missing")
  }
  return { ...command, snapshotId: record.snapshotId }
}

export function parseHostGuestRequest(value: unknown): HostGuestRequest {
  const record = requireRecord(value)
  const action = record.action
  if (
    action === "ensure-running" ||
    action === "ensure-paused" ||
    action === "ensure-stopped" ||
    action === "capture-snapshot"
  ) {
    return parseDesktopCommand(record)
  }
  const commandId = requireString(record, "commandId")
  const desktopId = requireString(record, "desktopId")
  if (action === "status" || action === "observe") {
    return { commandId, desktopId, action, ...optionalSandboxId(record) }
  }
  if (action === "shell") {
    const envs = optionalStringMap(record, "envs")
    const stdin = optionalString(record, "stdin")
    const timeoutMs = optionalPositiveNumber(record, "timeoutMs")
    const vaultLeaseId = optionalString(record, "vaultLeaseId")
    return {
      commandId,
      desktopId,
      action,
      command: requireString(record, "command"),
      ...(envs ? { envs } : {}),
      ...(stdin !== undefined ? { stdin } : {}),
      ...(timeoutMs !== undefined ? { timeoutMs } : {}),
      ...(vaultLeaseId ? { vaultLeaseId } : {}),
      ...optionalSandboxId(record),
    }
  }
  if (action === "vault-fill-login") {
    const submit = optionalBoolean(record, "submit")
    return {
      commandId,
      desktopId,
      action,
      vaultLeaseId: requiredText(record, "vaultLeaseId"),
      ...(submit !== undefined ? { submit } : {}),
      ...optionalSandboxId(record),
    }
  }
  if (action === "screenshot") {
    return { commandId, desktopId, action, ...optionalSandboxId(record) }
  }
  if (action === "read-file" || action === "write-file") {
    const path = requiredText(record, "path")
    if (action === "read-file") {
      return {
        commandId,
        desktopId,
        action,
        path,
        ...optionalSandboxId(record),
      }
    }
    return {
      commandId,
      desktopId,
      action,
      path,
      content: requireString(record, "content"),
      ...optionalSandboxId(record),
    }
  }
  if (action === "restore-snapshot") {
    return {
      commandId,
      desktopId,
      action,
      snapshotId: requiredText(record, "snapshotId"),
      ...optionalSandboxId(record),
    }
  }
  if (action === "delete-snapshot") {
    return {
      commandId,
      desktopId,
      action,
      snapshotId: requiredText(record, "snapshotId"),
    }
  }
  if (action === "upgrade") {
    return { commandId, desktopId, action, ...optionalSandboxId(record) }
  }
  throw new Error("unknown action")
}

function requiredText(record: Record<string, unknown>, key: string): string {
  const value = requireString(record, key)
  if (value.length === 0) throw new Error(`${key} is missing`)
  return value
}

function optionalSandboxId(record: Record<string, unknown>): {
  sandboxId?: string
} {
  const sandboxId = optionalString(record, "sandboxId")
  return sandboxId ? { sandboxId } : {}
}

function optionalString(
  record: Record<string, unknown>,
  key: string
): string | undefined {
  if (!(key in record) || record[key] === undefined) return undefined
  const value = record[key]
  if (typeof value !== "string") {
    throw new Error(`${key} is missing`)
  }
  return value
}

function optionalBoolean(
  record: Record<string, unknown>,
  key: string
): boolean | undefined {
  if (!(key in record) || record[key] === undefined) return undefined
  const value = record[key]
  if (typeof value !== "boolean") {
    throw new Error(`${key} must be a boolean`)
  }
  return value
}

function optionalPositiveNumber(
  record: Record<string, unknown>,
  key: string
): number | undefined {
  if (!(key in record) || record[key] === undefined) return undefined
  const value = record[key]
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${key} must be a positive number`)
  }
  return value
}

function optionalStringMap(
  record: Record<string, unknown>,
  key: string
): Record<string, string> | undefined {
  if (!(key in record) || record[key] === undefined) return undefined
  const value = record[key]
  if (!isRecord(value)) {
    throw new Error(`${key} must be an object`)
  }
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(value)) {
    if (typeof v !== "string") {
      throw new Error(`${key}.${k} must be a string`)
    }
    out[k] = v
  }
  return out
}

const IDLE_PHASES = new Set<IdleGuestPhase>([
  "stopped",
  "starting",
  "pausing",
  "paused",
  "error",
  "crashed",
  "missing",
])

function isIdlePhase(phase: string): phase is IdleGuestPhase {
  return IDLE_PHASES.has(phase as IdleGuestPhase)
}

function positiveInteger(record: Record<string, unknown>, key: string): number {
  const value = record[key]
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new Error(`${key} is missing`)
  }
  return value
}

function replyText(record: Record<string, unknown>): {
  stdout?: string
  stderr?: string
  exitCode?: number
} {
  const text: { stdout?: string; stderr?: string; exitCode?: number } = {}
  const stdout = optionalString(record, "stdout")
  const stderr = optionalString(record, "stderr")
  if (stdout !== undefined) text.stdout = stdout
  if (stderr !== undefined) text.stderr = stderr
  if (!("exitCode" in record) || record.exitCode === undefined) return text
  const exitCode = record.exitCode
  if (typeof exitCode !== "number" || !Number.isFinite(exitCode)) {
    throw new Error("exitCode is missing")
  }
  text.exitCode = exitCode
  return text
}

export function parseHostGuestReply(value: unknown): HostGuestReply {
  const record = requireRecord(value)
  const sandboxId = record.sandboxId
  if (sandboxId !== null && typeof sandboxId !== "string") {
    throw new Error("sandboxId is missing")
  }
  const phase = requireString(record, "phase")
  const text = replyText(record)
  if (phase === "running") {
    if (typeof sandboxId !== "string" || sandboxId.length === 0) {
      throw new Error("sandboxId is missing")
    }
    return {
      sandboxId,
      phase: "running",
      vncPort: positiveInteger(record, "vncPort"),
      ...text,
    }
  }
  if (!isIdlePhase(phase)) throw new Error("phase is missing")
  return { sandboxId, phase, ...text }
}

export function parseHostCapacity(value: unknown): HostCapacity {
  const record = requireRecord(value)
  const memAvailableMib = record.memAvailableMib
  if (
    memAvailableMib !== null &&
    (typeof memAvailableMib !== "number" || !Number.isFinite(memAvailableMib))
  ) {
    throw new Error("memAvailableMib is missing")
  }
  return {
    hostId: requireString(record, "hostId"),
    maxRunning: requireFiniteNumber(record, "maxRunning"),
    running: requireFiniteNumber(record, "running"),
    memAvailableMib,
    vmMemoryMib: requireFiniteNumber(record, "vmMemoryMib"),
    vncHost: requireString(record, "vncHost"),
    seenAt: requireString(record, "seenAt"),
  }
}
