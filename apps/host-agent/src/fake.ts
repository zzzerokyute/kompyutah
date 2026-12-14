import type {
  HostGuestReply,
  HostGuestRequest,
  IdleGuestPhase,
} from "@kompyutah/domain"

const phases = new Map<string, IdleGuestPhase | "running">()
const ports = new Map<string, number>()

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
  let phase = current
  if (request.action === "ensure-running") phase = "running"
  else if (request.action === "ensure-paused") phase = "paused"
  else if (request.action === "ensure-stopped") phase = "stopped"
  phases.set(request.desktopId, phase)
  return reply(request.desktopId, phase)
}
