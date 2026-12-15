export type MailMessage = {
  to: string
  subject: string
  text: string
}

export type MailErrorCode =
  | "recipient_not_verified"
  | "domain_not_onboarded"
  | "setup_in_progress"
  | "throttled"
  | "rejected"
  | "unconfigured"

export type MailResult =
  | { ok: true; backend: "capture" | "cloudflare" }
  | { ok: false; code: MailErrorCode; status?: number }

export type MailEnv = Record<string, string | undefined>
