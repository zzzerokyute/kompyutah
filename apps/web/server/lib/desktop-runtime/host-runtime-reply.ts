import type { HostGuestReply } from "@kompyutah/domain"

import { DesktopRuntimeError } from "@kompyutah/guest"

export function sandboxRefFromHostReply(reply: HostGuestReply): {
  sandboxId: string
  vncPort: number
} {
  if (reply.phase !== "running") {
    throw new DesktopRuntimeError(
      "Host agent did not return a running desktop",
      502,
      "DESKTOP_RUNTIME_ERROR"
    )
  }
  return { sandboxId: reply.sandboxId, vncPort: reply.vncPort }
}
