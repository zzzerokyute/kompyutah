import { and, count, eq, gte, ne } from "drizzle-orm"

import { db } from "@kompyutah/db"
import {
  desktopAuditLog,
  desktopSnapshot,
  member,
} from "@kompyutah/db/schema"
import {
  PLAN_CATALOG,
  entitlementsForRuntime,
  getPlanEntitlements,
  type EntitlementSummary,
} from "@kompyutah/plans"
import { parseServerEnv } from "@kompyutah/secrets"

function startOfUtcDay(): Date {
  const now = new Date()
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  )
}

export async function resolveUserEntitlements(
  userId: string,
  _activeOrganizationId?: string | null
): Promise<EntitlementSummary> {
  const dayStart = startOfUtcDay()

  const [mcpCountRows, snapshotCountRows] = await Promise.all([
    db
      .select({ total: count() })
      .from(desktopAuditLog)
      .where(
        and(
          eq(desktopAuditLog.userId, userId),
          eq(desktopAuditLog.actor, "agent"),
          ne(desktopAuditLog.status, "blocked"),
          gte(desktopAuditLog.createdAt, dayStart)
        )
      ),
    db
      .select({ total: count() })
      .from(desktopSnapshot)
      .where(eq(desktopSnapshot.userId, userId)),
  ])

  const limits = entitlementsForRuntime(
    getPlanEntitlements("free"),
    parseServerEnv(process.env).NODE_ENV
  )

  return {
    planId: "free",
    planName: limits.name,
    subscriptionStatus: null,
    source: "free",
    sourceOrganizationId: null,
    seats: null,
    limits,
    usage: {
      mcpCallsToday: Number(mcpCountRows[0]?.total ?? 0),
      snapshotCount: Number(snapshotCountRows[0]?.total ?? 0),
    },
  }
}

export async function resolveOrgEntitlement(organizationId: string): Promise<{
  planId: "team" | "free"
  subscriptionStatus: string | null
  seatsLimit: number
  maxMembers: number
  memberCount: number
  sharedTakeoverEnabled: boolean
}> {
  const memberCountRows = await db
    .select({ total: count() })
    .from(member)
    .where(eq(member.organizationId, organizationId))
  const memberCount = Number(memberCountRows[0]?.total ?? 0)

  return {
    planId: "free",
    subscriptionStatus: null,
    seatsLimit: PLAN_CATALOG.free.maxOrgSeatsDefault,
    maxMembers: PLAN_CATALOG.free.maxOrgSeatsDefault,
    memberCount,
    sharedTakeoverEnabled: false,
  }
}
