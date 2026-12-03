import "server-only"

import { env } from "@/server/env"

import { e2bDesktopRuntime } from "./e2b"
import { parseDesktopRuntime } from "./parse"
import type { DesktopRuntime } from "./types"

export { DesktopRuntimeError } from "./types"
export type {
  DesktopCommandResult,
  DesktopRuntime,
  DesktopRuntimeKind,
  DesktopSandboxRef,
  DesktopSandboxState,
} from "./types"

export function getDesktopRuntime(): DesktopRuntime {
  parseDesktopRuntime(env.DESKTOP_RUNTIME)
  return e2bDesktopRuntime
}
