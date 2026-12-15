import { APIError } from "better-auth/api"

export const EMAIL_SEND_LIMIT = {
  otp: { window: 60, max: 3 },
  magic: { window: 60, max: 5 },
} as const

export type EmailSendKind = keyof typeof EMAIL_SEND_LIMIT

export type EmailBucket = { count: number; lastRequest: number } | null

export function nextEmailBucket(
  row: EmailBucket,
  now: number,
  windowMs: number,
  max: number
): { allowed: boolean; count: number; lastRequest: number } {
  if (!row || now - row.lastRequest >= windowMs) {
    return { allowed: true, count: 1, lastRequest: now }
  }
  if (row.count >= max) {
    return { allowed: false, count: row.count, lastRequest: row.lastRequest }
  }
  return { allowed: true, count: row.count + 1, lastRequest: now }
}

export function emailRateLimitEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.NODE_ENV === "production" || env.KOMPYUTAH_AUTH_RATE_LIMIT === "on"
}

type LimitRow = { count: number; lastRequest: number }

type LimitAdapter = {
  findMany: <T>(args: {
    model: string
    where: Array<{ field: string; value: string }>
  }) => Promise<T[]>
  create: (args: {
    model: string
    data: Record<string, unknown>
  }) => Promise<unknown>
  update: (args: {
    model: string
    where: Array<{ field: string; value: string }>
    update: Record<string, unknown>
  }) => Promise<unknown>
}

export async function consumeEmailSendLimit(
  adapter: LimitAdapter,
  kind: EmailSendKind,
  email: string,
  now = Date.now()
): Promise<void> {
  const rule = EMAIL_SEND_LIMIT[kind]
  const key = `email|${kind}|${email.trim().toLowerCase()}`
  const where = [{ field: "key", value: key }]
  const rows = await adapter.findMany<LimitRow>({
    model: "rateLimit",
    where,
  })
  const current = rows[0]
    ? { count: Number(rows[0].count), lastRequest: Number(rows[0].lastRequest) }
    : null
  const next = nextEmailBucket(current, now, rule.window * 1000, rule.max)
  if (!next.allowed) {
    throw new APIError("TOO_MANY_REQUESTS", {
      message: "Too many requests. Please try again later.",
    })
  }
  if (!current) {
    await adapter.create({
      model: "rateLimit",
      data: { key, count: next.count, lastRequest: next.lastRequest },
    })
    return
  }
  await adapter.update({
    model: "rateLimit",
    where,
    update: { count: next.count, lastRequest: next.lastRequest },
  })
}
