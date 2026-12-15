import type { MailErrorCode, MailMessage, MailResult } from "./types"

const SEND_PATH = "/email/sending/send"

type CloudflareError = { code?: number; message?: string }

export function mapCloudflareFailure(
  status: number,
  body: unknown
): MailErrorCode {
  if (status === 429) return "throttled"
  const code = cloudflareErrorCode(body)
  if (code === 10208) return "recipient_not_verified"
  if (code === 10204) return "domain_not_onboarded"
  if (code === 10206) return "setup_in_progress"
  return "rejected"
}

export async function sendCloudflareEmail(
  message: MailMessage,
  config: { accountId: string; token: string; from: string },
  fetchImpl: typeof fetch = fetch
): Promise<MailResult> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${config.accountId}${SEND_PATH}`
  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: message.to,
      from: config.from,
      subject: message.subject,
      text: message.text,
    }),
  })
  if (response.ok) return { ok: true, backend: "cloudflare" }
  const body = await readJson(response)
  return {
    ok: false,
    code: mapCloudflareFailure(response.status, body),
    status: response.status,
  }
}

function cloudflareErrorCode(body: unknown): number | undefined {
  if (!body || typeof body !== "object") return undefined
  const errors = (body as { errors?: CloudflareError[] }).errors
  const code = errors?.[0]?.code
  return typeof code === "number" ? code : undefined
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  if (text.trim() === "") return undefined
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}
