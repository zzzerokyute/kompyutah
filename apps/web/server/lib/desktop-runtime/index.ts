import "server-only"

import { env } from "@/server/env"

import { e2bDesktopRuntime } from "./e2b"
import { createHostRpcRuntime } from "./host-runtime"
import { parseDesktopRuntime } from "./parse"
import type { DesktopRuntime } from "./types"

const hostRpcRuntime = createHostRpcRuntime()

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
  if (parseDesktopRuntime(env.DESKTOP_RUNTIME) === "e2b") {
    return e2bDesktopRuntime
  }
  return hostRpcRuntime
}
