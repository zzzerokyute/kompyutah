import type {
  HostGuestReply,
  HostGuestRequest,
  IdleGuestPhase,
} from "@kompyutah/domain"
import { DesktopRuntimeError } from "@kompyutah/guest"

const phases = new Map<string, IdleGuestPhase | "running">()
const ports = new Map<string, number>()
const files = new Map<string, Map<string, string>>()
const snapshots = new Map<string, Map<string, string>>()

const SHOT = Buffer.from("PNG").toString("base64")

function desktopFiles(desktopId: string): Map<string, string> {
  const current = files.get(desktopId)
  if (current) return current
  const created = new Map<string, string>()
  files.set(desktopId, created)
  return created
}

function copyFiles(source: Map<string, string>): Map<string, string> {
  return new Map(source)
}

function vncPortFor(desktopId: string): number {
  const current = ports.get(desktopId)
  if (current !== undefined) return current
  const port = 20_000 + ports.size
  ports.set(desktopId, port)
  return port
}

function reply(
  desktopId: string,
  phase: IdleGuestPhase | "running",
  text?: { stdout?: string; stderr?: string; exitCode?: number }
): HostGuestReply {
  const sandboxId = `fake-${desktopId}`
  if (phase === "running") {
    return { sandboxId, phase, vncPort: vncPortFor(desktopId), ...text }
  }
  return { sandboxId, phase, ...text }
}

export function answerFake(request: HostGuestRequest): HostGuestReply {
  const current = phases.get(request.desktopId) ?? "stopped"
  if (request.action === "shell") {
    return reply(request.desktopId, current, {
      stdout: "ok",
      stderr: "",
      exitCode: 0,
    })
  }
  if (request.action === "vault-fill-login") {
    phases.set(request.desktopId, "running")
    return reply(request.desktopId, "running", {
      stdout: "localhost",
      stderr: "filled",
      exitCode: 0,
    })
  }
  if (request.action === "screenshot") {
    phases.set(request.desktopId, "running")
    return reply(request.desktopId, "running", { stdout: SHOT })
  }
  if (request.action === "read-file") {
    phases.set(request.desktopId, "running")
    const text = desktopFiles(request.desktopId).get(request.path)
    if (text === undefined) {
      throw new DesktopRuntimeError(
        `no such file ${request.path}`,
        502,
        "MSB_READ_FAILED"
      )
    }
    return reply(request.desktopId, "running", { stdout: text })
  }
  if (request.action === "write-file") {
    phases.set(request.desktopId, "running")
    desktopFiles(request.desktopId).set(request.path, request.content)
    return reply(request.desktopId, "running", { stdout: "", exitCode: 0 })
  }
  if (request.action === "capture-snapshot") {
    const snapshotId = request.snapshotId ?? `snap-${request.desktopId}`
    snapshots.set(snapshotId, copyFiles(desktopFiles(request.desktopId)))
    return reply(request.desktopId, current, { stdout: snapshotId })
  }
  if (request.action === "restore-snapshot") {
    const stored = snapshots.get(request.snapshotId)
    if (!stored) {
      throw new DesktopRuntimeError(
        `snapshot ${request.snapshotId} does not exist`,
        404,
        "MSB_RESTORE_FAILED"
      )
    }
    files.set(request.desktopId, copyFiles(stored))
    phases.set(request.desktopId, "running")
    return reply(request.desktopId, "running")
  }
  if (request.action === "delete-snapshot") {
    const removed = snapshots.delete(request.snapshotId)
    return {
      sandboxId: null,
      phase: "stopped",
      stdout: removed ? "true" : "false",
      exitCode: removed ? 0 : 1,
    }
  }
  let phase = current
  if (request.action === "ensure-running" || request.action === "upgrade") {
    phase = "running"
  } else if (request.action === "ensure-paused") phase = "paused"
  else if (request.action === "ensure-stopped") phase = "stopped"
  phases.set(request.desktopId, phase)
  return reply(request.desktopId, phase)
}
