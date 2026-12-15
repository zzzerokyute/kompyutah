import type { MailEnv } from "./types"

export type MailMode = {
  capture: boolean
  captureRefused: boolean
  cloudflare: boolean
  realRecipients: string[]
}

export function readMailMode(env: MailEnv): MailMode {
  const deployment = (env.KOMPYUTAH_DEPLOYMENT ?? "").trim()
  const captureFlag = (env.MAIL_CAPTURE ?? "").trim() === "on"
  const captureToken = (env.MAIL_CAPTURE_TOKEN ?? "").trim()
  const captureRequested = captureFlag && captureToken !== ""
  const captureRefused = captureRequested && deployment === "production"
  const accountId = (env.CF_ACCOUNT_ID ?? "").trim()
  const token = (env.CF_EMAIL_API_TOKEN ?? "").trim()
  const from = (env.CF_EMAIL_FROM ?? "").trim()
  return {
    capture: captureRequested && !captureRefused,
    captureRefused,
    cloudflare: accountId !== "" && token !== "" && from !== "",
    realRecipients: (env.MAIL_REAL_RECIPIENTS ?? "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item !== ""),
  }
}

export function backendFor(
  mode: MailMode,
  recipient: string
): "capture" | "cloudflare" | "unconfigured" {
  const email = recipient.trim().toLowerCase()
  if (mode.capture && !mode.realRecipients.includes(email)) return "capture"
  if (mode.cloudflare) return "cloudflare"
  return "unconfigured"
}

let warned = false

export function logMailMode(env: MailEnv): void {
  if (warned) return
  warned = true
  const mode = readMailMode(env)
  if (mode.capture) {
    console.warn(
      "[kompyutah:mail] MAIL CAPTURE IS ON. Messages are stored for the capture endpoint. Cloudflare is used only for MAIL_REAL_RECIPIENTS. Do not enable this in production."
    )
  }
  if (mode.captureRefused) {
    console.error(
      "[kompyutah:mail] MAIL CAPTURE REFUSED because KOMPYUTAH_DEPLOYMENT=production."
    )
  }
}
