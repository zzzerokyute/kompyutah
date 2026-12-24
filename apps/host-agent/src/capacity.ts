import type {
  DesktopCommand,
  HostCapacity,
  HostGuestRequest,
} from "@kompyutah/domain"

export function trackDesktopCommand(
  running: Set<string>,
  command: DesktopCommand
): void {
  if (command.action === "ensure-running") running.add(command.desktopId)
  if (
    command.action === "ensure-paused" ||
    command.action === "ensure-stopped"
  ) {
    running.delete(command.desktopId)
  }
}

export function trackGuestRequest(
  running: Set<string>,
  request: HostGuestRequest
): void {
  if (
    request.action === "ensure-running" ||
    request.action === "ensure-paused" ||
    request.action === "ensure-stopped"
  ) {
    trackDesktopCommand(running, request)
  }
  if (request.action === "upgrade") running.add(request.desktopId)
}

export function hostCapacity(input: {
  hostId: string
  maxRunning: number
  running: number
  now: Date
  vncHost: string
}): HostCapacity {
  return {
    hostId: input.hostId,
    maxRunning: input.maxRunning,
    running: input.running,
    memAvailableMib: null,
    vmMemoryMib: 1536,
    vncHost: input.vncHost,
    seenAt: input.now.toISOString(),
  }
}
