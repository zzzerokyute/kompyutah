import type { DesktopCommand, HostCapacity } from "@kompyutah/domain"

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
