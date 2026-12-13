import type {
  DesktopCommand,
  HostCapacity,
  HostGuestReply,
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
    return { commandId, desktopId, action }
  }
  if (action === "shell") {
    return {
      commandId,
      desktopId,
      action,
      command: requireString(record, "command"),
    }
  }
  throw new Error("unknown action")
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

export function parseHostGuestReply(value: unknown): HostGuestReply {
  const record = requireRecord(value)
  const sandboxId = record.sandboxId
  if (sandboxId !== null && typeof sandboxId !== "string") {
    throw new Error("sandboxId is missing")
  }
  const reply: HostGuestReply = {
    sandboxId,
    phase: requireString(record, "phase"),
  }
  const stdout = optionalString(record, "stdout")
  const stderr = optionalString(record, "stderr")
  if (stdout !== undefined) reply.stdout = stdout
  if (stderr !== undefined) reply.stderr = stderr
  if (!("exitCode" in record) || record.exitCode === undefined) return reply
  const exitCode = record.exitCode
  if (typeof exitCode !== "number" || !Number.isFinite(exitCode)) {
    throw new Error("exitCode is missing")
  }
  return { ...reply, exitCode }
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
    seenAt: requireString(record, "seenAt"),
  }
}
