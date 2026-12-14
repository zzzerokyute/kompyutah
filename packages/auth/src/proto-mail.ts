import { appendFile } from "node:fs/promises"

export type ProtoMail = {
  to: string
  subject: string
  text: string
}

const CAPTURE_PATH = "/tmp/kompyutah-proto-mailbox.jsonl"

/**
 * Cloudflare Email Sending REST, public beta.
 * POST /accounts/{account_id}/email/sending/send
 * https://developers.cloudflare.com/api/email-sending/methods/send/
 * Called only when CF_EMAIL_API_TOKEN and CF_ACCOUNT_ID are both set.
 */
const CLOUDFLARE_SEND_PATH = "/email/sending/send"

export function protoEmailAuthEnabled(): boolean {
  return process.env.KOMPYUTAH_PROTO_EMAIL_AUTH === "1"
}

export async function sendProtoMail(message: ProtoMail): Promise<void> {
  const token = process.env.CF_EMAIL_API_TOKEN?.trim() ?? ""
  const accountId = process.env.CF_ACCOUNT_ID?.trim() ?? ""
  if (token !== "" && accountId !== "") {
    await sendCloudflare(message, token, accountId)
    return
  }
  const file = process.env.KOMPYUTAH_PROTO_MAILBOX?.trim() || CAPTURE_PATH
  const line = JSON.stringify({
    at: new Date().toISOString(),
    to: message.to,
    subject: message.subject,
    text: message.text,
  })
  await appendFile(file, `${line}\n`, "utf8")
}

async function sendCloudflare(
  message: ProtoMail,
  token: string,
  accountId: string
): Promise<void> {
  const from = process.env.CF_EMAIL_FROM?.trim() ?? ""
  if (from === "") {
    throw new Error(
      "CF_EMAIL_FROM is required when Cloudflare email is configured"
    )
  }
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}${CLOUDFLARE_SEND_PATH}`
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: message.to,
      from,
      subject: message.subject,
      text: message.text,
    }),
  })
  if (!response.ok) {
    const body = await response.text()
    throw new Error(
      `Cloudflare email send failed (${response.status}): ${body.slice(0, 180)}`
    )
  }
}
