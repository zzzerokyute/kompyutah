import { bearerMatches, captureToken } from "@kompyutah/auth/mail/capture-auth"
import { listCapturedMail } from "@kompyutah/auth/mail/capture"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET(request: Request) {
  const token = captureToken()
  if (
    token === "" ||
    !bearerMatches(request.headers.get("authorization"), token)
  ) {
    return new Response(null, { status: 404 })
  }
  const recipient = new URL(request.url).searchParams.get("to")?.trim() ?? ""
  if (recipient === "") {
    return Response.json({ messages: [] })
  }
  const messages = await listCapturedMail(recipient)
  return Response.json({ messages })
}
