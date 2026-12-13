import type { HostGuestReply, HostGuestRequest } from "@kompyutah/domain"

const phases = new Map<string, string>()

export function answerFake(request: HostGuestRequest): HostGuestReply {
  const sandboxId = `fake-${request.desktopId}`
  const current = phases.get(request.desktopId) ?? "stopped"
  if (request.action === "shell") {
    return {
      sandboxId,
      phase: current,
      stdout: "ok",
      stderr: "",
      exitCode: 0,
    }
  }
  let phase = current
  if (request.action === "ensure-running") phase = "running"
  else if (request.action === "ensure-paused") phase = "paused"
  else if (request.action === "ensure-stopped") phase = "stopped"
  phases.set(request.desktopId, phase)
  return { sandboxId, phase }
}
