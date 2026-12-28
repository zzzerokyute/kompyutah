import { createServer } from "node:net"

import { isDesktopVncPort, microsandboxVncPort } from "@kompyutah/desktop"

import { DesktopRuntimeError } from "./types"

export { microsandboxVncPort }

const NAME_LIMIT = 128
const PORT_BASE = 20_000
const PORT_SPAN = 1_000

export const VNC_PORT_MIN = PORT_BASE
export const VNC_PORT_MAX = PORT_BASE + PORT_SPAN - 1

export function microsandboxName(userId: string): string {
  const suffix =
    userId
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "default"
  return `desk-${suffix}`.slice(0, NAME_LIMIT).replace(/-+$/g, "")
}

export function microsandboxHomeVolumeName(desktopId: string): string {
  return `home-${microsandboxName(desktopId)}`
    .slice(0, NAME_LIMIT)
    .replace(/-+$/g, "")
}

export function microsandboxRestoreName(
  userId: string,
  now = Date.now()
): string {
  const stamp = `r${now}`
  const suffix =
    userId
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "default"
  const prefix = "desk-"
  const maxSuffix = NAME_LIMIT - prefix.length - 1 - stamp.length
  const trimmed = suffix.slice(0, Math.max(0, maxSuffix)).replace(/-+$/g, "")
  return `${prefix}${trimmed}-${stamp}`.slice(0, NAME_LIMIT)
}

const VNC_GUEST_PORT = 6080

export type VncPublish = {
  port: number
  bind: string | null
}

export function publishedVncEndpoint(config: unknown): VncPublish | null {
  let found: VncPublish | null = null
  const visit = (value: unknown): void => {
    if (found || value === null || typeof value !== "object") return
    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }
    const record = value as Record<string, unknown>
    const guest = record.guestPort ?? record.guest_port ?? record.guest
    const host = record.hostPort ?? record.host_port ?? record.host
    if (
      guest === VNC_GUEST_PORT &&
      typeof host === "number" &&
      Number.isInteger(host) &&
      host > 0 &&
      host <= 65535
    ) {
      const bind = record.hostBind ?? record.host_bind ?? record.bind
      found = {
        port: host,
        bind: typeof bind === "string" && bind.length > 0 ? bind : null,
      }
      return
    }
    for (const nested of Object.values(record)) visit(nested)
  }
  visit(config)
  return found
}

export function publishedVncHostPort(config: unknown): number | null {
  return publishedVncEndpoint(config)?.port ?? null
}

export async function planVncPublish(input: {
  storedPort: number | null
  storedBind: string | null
  configuredBind: string
  heldByOthers: readonly number[]
  portBusy: boolean
  allocate: (usedPorts: readonly number[]) => Promise<number>
}): Promise<{ port: number; bind: string; rebind: boolean }> {
  const held = new Set(input.heldByOthers)
  const stored = input.storedPort
  const unavailable =
    stored !== null && (!isDesktopVncPort(stored) || held.has(stored))
  const bindMismatch = input.storedBind !== input.configuredBind
  if (stored !== null && !unavailable && !input.portBusy && !bindMismatch) {
    return { port: stored, bind: input.configuredBind, rebind: false }
  }
  if (stored !== null && !unavailable && !input.portBusy) {
    return { port: stored, bind: input.configuredBind, rebind: true }
  }
  const used = [...held]
  if (stored !== null) used.push(stored)
  const port = await input.allocate(used)
  return { port, bind: input.configuredBind, rebind: true }
}

export function vncRebindCall(input: {
  nextPort: number
  nextBind: string
  previous: VncPublish | null
}): {
  ports: Array<{
    hostPort: number
    guestPort: 6080
    hostBind: string
    protocol: "tcp"
  }>
  portsRemove?: Array<{
    hostPort: number
    hostBind?: string
    protocol: "tcp"
  }>
} | null {
  if (
    input.previous &&
    input.previous.port === input.nextPort &&
    input.previous.bind === input.nextBind
  ) {
    return null
  }
  const call: {
    ports: Array<{
      hostPort: number
      guestPort: 6080
      hostBind: string
      protocol: "tcp"
    }>
    portsRemove?: Array<{
      hostPort: number
      hostBind?: string
      protocol: "tcp"
    }>
  } = {
    ports: [
      {
        hostPort: input.nextPort,
        guestPort: 6080,
        hostBind: input.nextBind,
        protocol: "tcp",
      },
    ],
  }
  if (
    input.previous &&
    (input.previous.port !== input.nextPort ||
      input.previous.bind !== input.nextBind)
  ) {
    const remove: { hostPort: number; hostBind?: string; protocol: "tcp" } = {
      hostPort: input.previous.port,
      protocol: "tcp",
    }
    if (input.previous.bind) remove.hostBind = input.previous.bind
    call.portsRemove = [remove]
  }
  return call
}

export function vncRebindLog(event: {
  desktopId: string
  sandboxId: string
  vncPort: number
  fromPort: number | null
  fromBind: string | null
}): string {
  return JSON.stringify({
    code: "MSB_VNC_REBIND",
    desktopId: event.desktopId,
    sandboxId: event.sandboxId,
    vncPort: event.vncPort,
    fromPort: event.fromPort,
    fromBind: event.fromBind,
  })
}

export function probeVncPortFree(
  port: number,
  bind = "127.0.0.1"
): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer()
    const finish = (free: boolean) => {
      server.close(() => resolve(free))
    }
    server.once("error", () => resolve(false))
    server.listen(port, bind, () => finish(true))
  })
}

export async function allocateMicrosandboxVncPort(input: {
  usedPorts: Iterable<number | null | undefined>
  probe: (port: number) => Promise<boolean>
}): Promise<number> {
  const used = new Set<number>()
  for (const port of input.usedPorts) {
    if (typeof port === "number") used.add(port)
  }
  for (let port = VNC_PORT_MIN; port <= VNC_PORT_MAX; port += 1) {
    if (!isDesktopVncPort(port) || used.has(port)) continue
    if (await input.probe(port)) return port
  }
  throw new DesktopRuntimeError(
    "No free VNC port between 20000 and 20999.",
    503,
    "MSB_VNC_PORT_EXHAUSTED"
  )
}

export type ListedSandboxPort = {
  name: string
  config: unknown
}

export function recordedVncPort(sandbox: ListedSandboxPort): number {
  return (
    publishedVncHostPort(sandbox.config) ?? microsandboxVncPort(sandbox.name)
  )
}

export async function collectUsedVncPorts(
  loadPage: (cursor?: string) => Promise<{
    sandboxes: readonly ListedSandboxPort[]
    nextCursor?: string | null
  }>
): Promise<number[]> {
  const ports: number[] = []
  const seen = new Set<string>()
  let cursor: string | undefined
  for (let page = 0; page < 50; page += 1) {
    const listed = await loadPage(cursor)
    for (const sandbox of listed.sandboxes) {
      if (seen.has(sandbox.name)) continue
      seen.add(sandbox.name)
      ports.push(recordedVncPort(sandbox))
    }
    const next = listed.nextCursor ?? undefined
    if (!next || next === cursor) break
    cursor = next
  }
  return ports
}

function errorText(error: unknown, depth = 0): string {
  if (depth > 4 || error == null) return ""
  if (typeof error === "string") return error
  if (error instanceof Error) {
    const cause = errorText(error.cause, depth + 1)
    return cause ? `${error.message}\n${cause}` : error.message
  }
  return ""
}

export function isVncAddressInUse(error: unknown): boolean {
  return /address already in use|EADDRINUSE/i.test(errorText(error))
}

export class VncPortInUseError extends DesktopRuntimeError {
  readonly vncPort: number
  readonly sandboxId: string

  constructor(sandboxId: string, vncPort: number) {
    super(`VNC port ${vncPort} is already in use`, 409, "MSB_VNC_PORT_IN_USE")
    this.vncPort = vncPort
    this.sandboxId = sandboxId
  }
}

export function vncPortConflict(
  sandboxId: string,
  vncPort: number,
  error: unknown
): VncPortInUseError | null {
  if (error instanceof VncPortInUseError) return error
  if (!isVncAddressInUse(error)) return null
  return new VncPortInUseError(sandboxId, vncPort)
}

export function microsandboxVncUrl(
  name: string,
  host: string,
  options?: { viewOnly?: boolean; port?: number }
): string {
  const viewOnly = options?.viewOnly ? "&view_only=true" : ""
  const port = options?.port ?? microsandboxVncPort(name)
  return `http://${host}:${port}/vnc.html?autoconnect=true&resize=scale${viewOnly}`
}
