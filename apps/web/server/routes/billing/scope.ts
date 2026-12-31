import type { CardCheckoutRequest, PaidPlan } from "@kompyutah/billing/service"

export type BillingScope =
  | {
      ok: true
      kind: "user" | "organization"
      referenceId: string
      plan: PaidPlan
      canManage: boolean
    }
  | { ok: false; status: 403; code: "BILLING_FORBIDDEN" }

/**
 * Which reference a billing request acts on. The user's own id, or an
 * organization the user belongs to. Only an owner or admin may buy for the
 * organization. `memberRole` is the user's role in `organizationId`, or
 * null when they are not a member.
 */
export function resolveBillingScope(
  userId: string,
  organizationId: string | null | undefined,
  memberRole: string | null
): BillingScope {
  if (!organizationId) {
    return {
      ok: true,
      kind: "user",
      referenceId: userId,
      plan: "personal",
      canManage: true,
    }
  }
  if (memberRole === null) {
    return { ok: false, status: 403, code: "BILLING_FORBIDDEN" }
  }
  const roles = memberRole.split(",").map((role) => role.trim())
  return {
    ok: true,
    kind: "organization",
    referenceId: organizationId,
    plan: "team",
    canManage: roles.includes("owner") || roles.includes("admin"),
  }
}

export const TEAM_CARD_CLOSED = {
  code: "TEAM_CLOSED",
  message: "Team card checkout is closed.",
} as const

export const CARD_EMAIL_REQUIRED = {
  code: "EMAIL_REQUIRED",
  message:
    "Add and verify a real email in account settings before paying by card.",
} as const

/** Placeholder mailboxes such as X sign-in addresses cannot receive card receipts. */
export function isPlaceholderEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(".invalid")
}

/** Card checkout needs a verified mailbox that is not a placeholder. */
export function cardCheckoutEmailReady(user: {
  email: string
  emailVerified: boolean
}): boolean {
  return user.emailVerified && !isPlaceholderEmail(user.email)
}

/** Team checkout is closed on every card route, including organization billing. */
export function teamCardCheckoutClosed(scope: {
  kind: "user" | "organization"
  plan: PaidPlan
}): boolean {
  return scope.kind === "organization" || scope.plan === "team"
}

/**
 * The card checkout the service receives, built only from server state. A
 * user who signed in by email may have no name, and the service needs one.
 * Team checkout is closed, so this only builds a Personal request.
 */
export function cardCheckoutRequest(
  user: { email: string; name: string },
  scope: { referenceId: string; plan: PaidPlan }
): CardCheckoutRequest {
  if (scope.plan !== "personal") {
    throw new Error("Team card checkout is closed")
  }
  const name = (user.name.trim() || user.email).slice(0, 200)
  return {
    referenceId: scope.referenceId,
    plan: "personal",
    customer: { email: user.email, name },
  }
}
