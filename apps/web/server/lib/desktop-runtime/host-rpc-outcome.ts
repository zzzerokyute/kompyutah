import type { HostGuestRequest } from "@kompyutah/domain"
import { DesktopRuntimeError } from "@kompyutah/guest"

export const HOST_RPC_TIMEOUT_MS = 120_000
export const DESKTOP_UPGRADE_RPC_TIMEOUT_MS = 600_000

const HOST_RPC_NO_REPLY = "HOST_RPC_NO_REPLY"

export function hostRpcTimeoutMs(action: HostGuestRequest["action"]): number {
  return action === "upgrade"
    ? DESKTOP_UPGRADE_RPC_TIMEOUT_MS
    : HOST_RPC_TIMEOUT_MS
}

/**
 * Names a failed NATS request. NATS answers 503 when no host agent is
 * subscribed, so the request was never delivered. After any other failure the
 * host may still be doing the work.
 */
export function hostRequestError(error: unknown): DesktopRuntimeError {
  const natsCode =
    error instanceof Error && "code" in error ? error.code : undefined
  if (natsCode === "503") {
    return new DesktopRuntimeError(
      "The desktop host is not available.",
      502,
      "DESKTOP_RUNTIME_ERROR"
    )
  }
  return new DesktopRuntimeError(
    "The desktop host did not answer in time.",
    502,
    HOST_RPC_NO_REPLY
  )
}

export function hostMayStillBeWorking(error: unknown): boolean {
  return (
    error instanceof DesktopRuntimeError && error.code === HOST_RPC_NO_REPLY
  )
}
