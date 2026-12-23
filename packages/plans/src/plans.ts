export type PlanId = "free" | "personal" | "team"

export type PlanEntitlements = {
  id: PlanId
  name: string
  priceMonthlyCents: number
  perSeat: boolean
  trialDays: number
  dailyMcpCallsLimit: number | null
  maxSnapshots: number
  maxVaultItems: number
  auditRetentionDays: number
  sandboxTimeoutSeconds: number
  sharedVncWatch: boolean
  sharedVncTakeover: boolean
  maxOrgSeatsDefault: number
}

export type EntitlementSummary = {
  planId: PlanId
  planName: string
  subscriptionStatus: "active" | null
  rail: "dodo" | "komp" | null
  endsAt: string | null
  source: "free" | "user" | "organization"
  sourceOrganizationId: string | null
  seats: number | null
  limits: PlanEntitlements
  usage: {
    mcpCallsToday: number
    snapshotCount: number
  }
}

/** Member cap of an organization with a live Team grant. */
export const TEAM_MAX_MEMBERS = 100

export const PLAN_RANK: Record<PlanId, number> = {
  free: 0,
  personal: 1,
  team: 2,
}

export const PLAN_CATALOG: Record<PlanId, PlanEntitlements> = {
  free: {
    id: "free",
    name: "Free",
    priceMonthlyCents: 0,
    perSeat: false,
    trialDays: 0,
    dailyMcpCallsLimit: 1000,
    maxSnapshots: 1,
    maxVaultItems: 3,
    auditRetentionDays: 7,
    sandboxTimeoutSeconds: 1800,
    sharedVncWatch: true,
    sharedVncTakeover: false,
    maxOrgSeatsDefault: 2,
  },
  personal: {
    id: "personal",
    name: "Personal",
    priceMonthlyCents: 1900,
    perSeat: false,
    trialDays: 0,
    dailyMcpCallsLimit: null,
    maxSnapshots: 10,
    maxVaultItems: 100,
    auditRetentionDays: 30,
    sandboxTimeoutSeconds: 3600,
    sharedVncWatch: true,
    sharedVncTakeover: false,
    maxOrgSeatsDefault: 2,
  },
  team: {
    id: "team",
    name: "Team",
    priceMonthlyCents: 3900,
    perSeat: true,
    trialDays: 0,
    dailyMcpCallsLimit: null,
    maxSnapshots: 25,
    maxVaultItems: 500,
    auditRetentionDays: 90,
    sandboxTimeoutSeconds: 3600,
    sharedVncWatch: true,
    sharedVncTakeover: true,
    maxOrgSeatsDefault: 5,
  },
}

export function getPlanEntitlements(planId: PlanId): PlanEntitlements {
  return PLAN_CATALOG[planId]
}

export function entitlementsForRuntime(
  limits: PlanEntitlements,
  nodeEnv: "development" | "production"
): PlanEntitlements {
  if (nodeEnv !== "development") return limits
  return { ...limits, dailyMcpCallsLimit: null }
}

export function normalizePlanId(value: string | null | undefined): PlanId {
  if (!value) return "free"
  const lower = value.trim().toLowerCase()
  if (lower === "personal") return "personal"
  if (lower === "team") return "team"
  return "free"
}
