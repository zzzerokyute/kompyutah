import { timingSafeEqual } from "node:crypto"

import { readMailMode } from "./policy"
import type { MailEnv } from "./types"

export function captureToken(env: MailEnv = process.env): string {
  if (!readMailMode(env).capture) return ""
  return (env.MAIL_CAPTURE_TOKEN ?? "").trim()
}

export function bearerMatches(header: string | null, token: string): boolean {
  if (token === "" || header === null) return false
  const prefix = "Bearer "
  if (!header.startsWith(prefix)) return false
  const presented = header.slice(prefix.length)
  const left = Buffer.from(presented)
  const right = Buffer.from(token)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}
