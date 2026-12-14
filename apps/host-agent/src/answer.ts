import type { HostGuestReply, HostGuestRequest } from "@kompyutah/domain"

import { answerFake } from "./fake"

export async function answerGuest(
  request: HostGuestRequest
): Promise<HostGuestReply> {
  if ((process.env.HOST_AGENT_RUNTIME ?? "fake") === "microsandbox") {
    const { answerMicrosandbox } = await import("./microsandbox")
    return answerMicrosandbox(request)
  }
  return answerFake(request)
}
