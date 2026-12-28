import { microsandboxVncPort } from "./vnc-port"

export type VncProxyDecision =
  | {
      ok: true
      sandboxId: string
      upstreamPort: number
      desktopId: string
      inputControl: boolean
      vncHost: string
    }
  | {
      ok: false
      status: 401 | 403 | 404 | 409
      code: string
      message: string
    }

export function decideVncProxy(input: {
  allowedHosts?: readonly string[]
  sessionUserId: string | null
  desktop: {
    id?: string
    userId: string
    sandboxId: string | null
    status: string
    vncPort?: number | null
    vncHost?: string | null
  } | null
  inputControl?: boolean
  stream:
    | { ok: true }
    | { ok: false; status: 403 | 404; code: string; message: string }
    | null
}): VncProxyDecision {
  if (input.sessionUserId === null) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Authentication required",
    }
  }

  if (
    input.desktop === null ||
    (input.stream && !input.stream.ok && input.stream.status === 404)
  ) {
    return {
      ok: false,
      status: 404,
      code: "DESKTOP_NOT_FOUND",
      message: "Desktop not found.",
    }
  }

  if (!input.stream || !input.stream.ok) {
    return {
      ok: false,
      status: input.stream?.status ?? 403,
      code: input.stream?.code ?? "FORBIDDEN",
      message: input.stream?.message ?? "Access denied for this desktop.",
    }
  }

  if (input.desktop.status !== "running" || !input.desktop.sandboxId) {
    return {
      ok: false,
      status: 409,
      code: "DESKTOP_NOT_RUNNING",
      message: "Desktop is not running.",
    }
  }

  const vncHost = input.desktop.vncHost?.trim() ?? ""
  if (vncHost.length === 0) {
    return {
      ok: false,
      status: 409,
      code: "DESKTOP_HOST_UNKNOWN",
      message: "Desktop has no VNC host.",
    }
  }

  const storedPort = input.desktop.vncPort
  const upstreamPort =
    typeof storedPort === "number"
      ? storedPort
      : microsandboxVncPort(input.desktop.sandboxId)

  if (
    !/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/.test(vncHost) ||
    !input.allowedHosts?.includes(vncHost) ||
    !Number.isInteger(upstreamPort) ||
    upstreamPort < 20000 ||
    upstreamPort > 20999
  ) {
    return {
      ok: false,
      status: 409,
      code: "VNC_TARGET_DENIED",
      message: "Desktop display target is unavailable.",
    }
  }

  return {
    ok: true,
    sandboxId: input.desktop.sandboxId,
    upstreamPort,
    desktopId: input.desktop.id ?? "",
    inputControl: input.inputControl === true,
    vncHost,
  }
}
