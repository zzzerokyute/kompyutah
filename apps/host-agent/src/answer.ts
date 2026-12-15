import type { HostGuestReply, HostGuestRequest } from "@kompyutah/domain"

import { answerFake } from "./fake"

export function guestErrorPayload(
  error: unknown
): string | { code: string; message: string; status: number } {
  const detail = error instanceof Error ? error.message : "guest request failed"
  const code =
    error instanceof Error && "code" in error && typeof error.code === "string"
      ? error.code
      : undefined
  const status =
    error instanceof Error &&
    "status" in error &&
    typeof error.status === "number"
      ? error.status
      : undefined
  if (code) return { code, message: detail, status: status ?? 502 }
  return detail
}

export async function answerGuest(
  request: HostGuestRequest
): Promise<HostGuestReply> {
  if ((process.env.HOST_AGENT_RUNTIME ?? "fake") === "microsandbox") {
    const { answerMicrosandbox } = await import("./microsandbox")
    return answerMicrosandbox(request)
  }
  return answerFake(request)
}
