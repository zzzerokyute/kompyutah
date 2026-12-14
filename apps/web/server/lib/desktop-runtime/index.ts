import "server-only"

import { env } from "@/server/env"

import { e2bDesktopRuntime } from "./e2b"
import { createHostRpcRuntime } from "./host-runtime"
import { parseDesktopRuntime, type DesktopRuntime } from "@kompyutah/guest"

const hostRpcRuntime = createHostRpcRuntime()

export {
  DesktopRuntimeError,
  type DesktopCommandResult,
  type DesktopRuntime,
  type DesktopRuntimeKind,
  type DesktopSandboxRef,
  type DesktopSandboxState,
  type ObservedSandbox,
} from "@kompyutah/guest"
export { configuredDesktopTemplateId } from "@kompyutah/desktop/server"

export function getDesktopRuntime(): DesktopRuntime {
  if (parseDesktopRuntime(env.DESKTOP_RUNTIME) === "e2b") {
    return e2bDesktopRuntime
  }
  return hostRpcRuntime
}
