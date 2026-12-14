import type { HostGuestReply, HostGuestRequest } from "@kompyutah/domain"

type GuestRuntime = Awaited<ReturnType<typeof loadRuntime>>

let started: GuestRuntime | undefined

function imageName(): string {
  const image = process.env.MICROSANDBOX_DESKTOP_IMAGE?.trim()
  return image && image.length > 0 ? image : "kompyutah-desktop:local"
}

function positiveNumber(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

async function loadRuntime() {
  const { createMicrosandboxRuntime } =
    await import("../../web/server/lib/desktop-runtime/microsandbox")
  return createMicrosandboxRuntime({
    image: imageName(),
    memoryMib: positiveNumber(
      process.env.MICROSANDBOX_DESKTOP_MEMORY_MIB,
      1536
    ),
    cpus: positiveNumber(process.env.MICROSANDBOX_DESKTOP_CPUS, 2),
    vncHost: process.env.MICROSANDBOX_VNC_HOST?.trim() || "127.0.0.1",
    vncBind: process.env.MICROSANDBOX_VNC_BIND?.trim() || "127.0.0.1",
    listUsedVncPorts: async () => [],
  })
}

async function runtime(): Promise<GuestRuntime> {
  if (!started) started = await loadRuntime()
  return started
}

export async function answerMicrosandbox(
  request: HostGuestRequest
): Promise<HostGuestReply> {
  const { microsandboxName } =
    await import("../../web/server/lib/desktop-runtime/microsandbox-address")
  const guest = await runtime()
  const sandboxId = microsandboxName(request.desktopId)
  switch (request.action) {
    case "ensure-running": {
      const created = await guest.create({
        templateId: imageName(),
        userId: request.desktopId,
      })
      return { sandboxId: created.sandboxId, phase: "running" }
    }
    case "ensure-paused": {
      await guest.pause(sandboxId)
      return { sandboxId, phase: "paused" }
    }
    case "ensure-stopped": {
      await guest.kill(sandboxId)
      return { sandboxId, phase: "stopped" }
    }
    case "capture-snapshot": {
      const captured = await guest.snapshot(
        sandboxId,
        request.snapshotId ? { name: request.snapshotId } : undefined
      )
      const phase = await guest.observe(sandboxId)
      return { sandboxId, phase, stdout: captured.snapshotId }
    }
    case "status": {
      const live = await guest.get(sandboxId)
      if (!live) return { sandboxId: null, phase: "missing" }
      return { sandboxId: live.sandboxId, phase: live.state }
    }
    case "observe": {
      const phase = await guest.observe(sandboxId)
      return { sandboxId, phase }
    }
    case "shell": {
      const result = await guest.run(sandboxId, request.command)
      const phase = await guest.observe(sandboxId)
      return {
        sandboxId,
        phase,
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
      }
    }
    default: {
      const unreachable: never = request
      return unreachable
    }
  }
}
