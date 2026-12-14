import { createServer } from "node:net"

import { DesktopRuntimeError } from "./types"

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

export function publishedVncHostPort(config: unknown): number | null {
  const found: number[] = []
  const visit = (value: unknown): void => {
    if (value === null || typeof value !== "object") return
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
      found.push(host)
    }
    for (const nested of Object.values(record)) visit(nested)
  }
  visit(config)
  return found[0] ?? null
}

export function microsandboxVncPort(name: string): number {
  let hash = 0
  for (const char of name) {
    hash = (hash * 33 + char.charCodeAt(0)) >>> 0
  }
  return PORT_BASE + (hash % PORT_SPAN)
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
    if (used.has(port)) continue
    if (await input.probe(port)) return port
  }
  throw new DesktopRuntimeError(
    "No free VNC port between 20000 and 20999.",
    503,
    "MSB_VNC_PORT_EXHAUSTED"
  )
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
