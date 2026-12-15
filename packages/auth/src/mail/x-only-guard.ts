import { createHash } from "node:crypto"

import { APIError } from "better-auth/api"

const X_PROVIDER = "twitter"

type ProofUser = {
  emailVerified: boolean
}

type ProofAccount = {
  providerId: string
}

/**
 * An unverified user whose every account is X must not be signed in by
 * email OTP or a magic link. Better Auth would otherwise delete those
 * account rows and sessions, then mint a session.
 */
export function isXOnlyUnverified(
  user: ProofUser | null | undefined,
  accounts: ProofAccount[]
): boolean {
  if (!user || user.emailVerified) return false
  if (accounts.length === 0) return false
  return accounts.every((account) => account.providerId === X_PROVIDER)
}

export function magicLinkLookupIdentifier(token: string): string {
  const hashed = createHash("sha256").update(token).digest("base64url")
  return `magic-link:${hashed}`
}

export function emailFromMagicLinkValue(value: string): string | null {
  try {
    const parsed = JSON.parse(value) as { type?: string; email?: string }
    if (parsed.type !== "magic-link") return null
    if (typeof parsed.email !== "string" || parsed.email.trim() === "") {
      return null
    }
    return parsed.email
  } catch {
    return null
  }
}

type ProofLookup = {
  findUserByEmail: (
    email: string,
    options?: { includeAccounts: boolean }
  ) => Promise<{
    user: ProofUser
    accounts?: ProofAccount[]
  } | null>
  findVerificationValue: (
    identifier: string
  ) => Promise<{ value: string } | null>
}

/**
 * Same failure for a wrong code and for an X-only unverified mailbox.
 * The message does not say whether a user exists.
 */
export async function rejectXOnlyUnverifiedProof(
  path: string,
  body: { email?: unknown } | null | undefined,
  query: { token?: unknown } | null | undefined,
  adapter: ProofLookup
): Promise<void> {
  const email = await emailForProof(path, body, query, adapter)
  if (!email) return
  const found = await adapter.findUserByEmail(email, { includeAccounts: true })
  if (!found) return
  if (!isXOnlyUnverified(found.user, found.accounts ?? [])) return
  throw new APIError("BAD_REQUEST", { message: "Invalid email or code" })
}

async function emailForProof(
  path: string,
  body: { email?: unknown } | null | undefined,
  query: { token?: unknown } | null | undefined,
  adapter: ProofLookup
): Promise<string | null> {
  if (path === "/sign-in/email-otp") {
    return typeof body?.email === "string" ? body.email : null
  }
  if (path !== "/magic-link/verify") return null
  const token = query?.token
  if (typeof token !== "string" || token === "") return null
  const pending = await adapter.findVerificationValue(
    magicLinkLookupIdentifier(token)
  )
  if (!pending) return null
  return emailFromMagicLinkValue(pending.value)
}
