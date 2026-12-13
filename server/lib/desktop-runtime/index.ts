import "server-only"

import { db } from "@/server/db"
import { desktop } from "@/server/db/schema"
import { env } from "@/server/env"

import { e2bDesktopRuntime } from "./e2b"
import { createMicrosandboxRuntime } from "./microsandbox"
import { parseDesktopRuntime } from "./parse"
import type { DesktopRuntime } from "./types"

async function listUsedVncPorts(): Promise<number[]> {
  const rows = await db.select({ vncPort: desktop.vncPort }).from(desktop)
  return rows.flatMap((row) =>
    typeof row.vncPort === "number" ? [row.vncPort] : []
  )
}

export { DesktopRuntimeError } from "./types"
export type {
  DesktopCommandResult,
  DesktopRuntime,
  DesktopRuntimeKind,
  DesktopSandboxRef,
  DesktopSandboxState,
  ObservedSandbox,
} from "./types"

export function configuredDesktopTemplateId(): string {
  if (parseDesktopRuntime(env.DESKTOP_RUNTIME) === "microsandbox") {
    return env.MICROSANDBOX_DESKTOP_IMAGE
  }
  return env.E2B_DESKTOP_TEMPLATE
}

export function getDesktopRuntime(): DesktopRuntime {
  const kind = parseDesktopRuntime(env.DESKTOP_RUNTIME)
  if (kind === "microsandbox") {
    return createMicrosandboxRuntime({
      image: env.MICROSANDBOX_DESKTOP_IMAGE,
      memoryMib: env.MICROSANDBOX_DESKTOP_MEMORY_MIB,
      cpus: env.MICROSANDBOX_DESKTOP_CPUS,
      vncHost: env.MICROSANDBOX_VNC_HOST,
      vncBind: env.MICROSANDBOX_VNC_BIND,
      listUsedVncPorts,
    })
  }
  return e2bDesktopRuntime
}
