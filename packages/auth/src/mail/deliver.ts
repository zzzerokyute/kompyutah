import { saveCapturedMail } from "./capture-store"
import { sendCloudflareEmail } from "./cloudflare"
import { backendFor, readMailMode } from "./policy"
import type { MailEnv, MailMessage, MailResult } from "./types"

export async function deliverMail(
  message: MailMessage,
  env: MailEnv = process.env
): Promise<MailResult> {
  const mode = readMailMode(env)
  const backend = backendFor(mode, message.to)
  if (backend === "capture") {
    await saveCapturedMail(message)
    return { ok: true, backend: "capture" }
  }
  if (backend === "unconfigured") return { ok: false, code: "unconfigured" }
  return sendCloudflareEmail(message, {
    accountId: (env.CF_ACCOUNT_ID ?? "").trim(),
    token: (env.CF_EMAIL_API_TOKEN ?? "").trim(),
    from: (env.CF_EMAIL_FROM ?? "").trim(),
  })
}

export function logMailFailure(result: MailResult): void {
  if (result.ok) return
  const status = result.status === undefined ? "" : ` status=${result.status}`
  console.error(`[kompyutah:mail] send failed code=${result.code}${status}`)
}
