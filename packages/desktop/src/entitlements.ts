import { and, count, eq, gte, ne } from "drizzle-orm"

import { bestGrant, liveGrants, type Grant } from "@kompyutah/billing"
import { db } from "@kompyutah/db"
import { desktopAuditLog, desktopSnapshot, member } from "@kompyutah/db/schema"
import {
  PLAN_CATALOG,
  TEAM_MAX_MEMBERS,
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
  activeOrganizationId?: string | null,
  opts: { fresh?: boolean; onGrants?: (grants: Grant[]) => void } = {}
): Promise<EntitlementSummary> {
  const dayStart = startOfUtcDay()

  const [memberships, mcpCountRows, snapshotCountRows] = await Promise.all([
    db
      .select({ organizationId: member.organizationId })
      .from(member)
      .where(eq(member.userId, userId)),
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

  const grants = await liveGrants(
    [userId, ...memberships.map((m) => m.organizationId)],
    { fresh: opts.fresh }
  )
  opts.onGrants?.(grants)
  const grant = bestGrant(grants, userId, activeOrganizationId)
  const limits = entitlementsForRuntime(
    getPlanEntitlements(grant?.plan ?? "free"),
    parseServerEnv(process.env).NODE_ENV
  )

  return {
    planId: grant?.plan ?? "free",
    planName: limits.name,
    subscriptionStatus: grant ? "active" : null,
    rail: grant?.rail ?? null,
    endsAt: grant?.endsAt ?? null,
    source: !grant
      ? "free"
      : grant.referenceId === userId
        ? "user"
        : "organization",
    sourceOrganizationId:
      grant && grant.referenceId !== userId ? grant.referenceId : null,
    seats: grant?.seats ?? null,
    limits,
    usage: {
      mcpCallsToday: Number(mcpCountRows[0]?.total ?? 0),
      snapshotCount: Number(snapshotCountRows[0]?.total ?? 0),
    },
  }
}

export async function resolveOrgEntitlement(
  organizationId: string,
  opts: {
    fresh?: boolean
    memberCount?: number
    grants?: readonly Grant[]
  } = {}
): Promise<{
  planId: "team" | "free"
  subscriptionStatus: "active" | null
  seatsLimit: number
  maxMembers: number
  memberCount: number
  sharedTakeoverEnabled: boolean
}> {
  const [grants, memberCount] = await Promise.all([
    opts.grants !== undefined
      ? Promise.resolve(opts.grants)
      : liveGrants([organizationId], { fresh: opts.fresh }),
    opts.memberCount !== undefined
      ? Promise.resolve(opts.memberCount)
      : db
          .select({ total: count() })
          .from(member)
          .where(eq(member.organizationId, organizationId))
          .then((rows) => Number(rows[0]?.total ?? 0)),
  ])
  const team = grants.find(
    (grant) => grant.referenceId === organizationId && grant.plan === "team"
  )

  return {
    planId: team ? "team" : "free",
    subscriptionStatus: team ? "active" : null,
    seatsLimit: team
      ? Math.max(team.seats ?? memberCount, memberCount)
      : PLAN_CATALOG.free.maxOrgSeatsDefault,
    maxMembers: team ? TEAM_MAX_MEMBERS : PLAN_CATALOG.free.maxOrgSeatsDefault,
    memberCount,
    sharedTakeoverEnabled: Boolean(team),
  }
}
