import type { CardCheckoutRequest, PaidPlan } from "@kompyutah/billing/service"
import { TEAM_MAX_MEMBERS } from "@kompyutah/plans"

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

/**
 * The card checkout the service receives, built only from server state. A
 * user who signed in by email may have no name, and the service needs one.
 */
export function cardCheckoutRequest(
  user: { email: string; name: string },
  scope: { referenceId: string; plan: PaidPlan },
  requestedSeats: number | undefined,
  memberCount: number
): CardCheckoutRequest {
  const name = (user.name.trim() || user.email).slice(0, 200)
  const customer = { email: user.email, name }
  if (scope.plan === "personal") {
    return { referenceId: scope.referenceId, plan: "personal", customer }
  }
  const seats = Math.min(
    TEAM_MAX_MEMBERS,
    Math.max(1, memberCount, Math.floor(requestedSeats ?? 0))
  )
  return { referenceId: scope.referenceId, plan: "team", seats, customer }
}
