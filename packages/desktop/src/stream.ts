import { and, asc, desc, eq, gt, gte } from "drizzle-orm"

import { db } from "@kompyutah/db"
import {
  desktop,
  desktopAuditLog,
  desktopSnapshot,
  member,
  user,
} from "@kompyutah/db/schema"

import { resolveUserEntitlements } from "./entitlements"
import { noticesForDesktop } from "./human-help-db"
import { realtimePublicOrigin } from "./origin"
import { decideTeammateDesktopAccess } from "./teammate-access"
import { toBrowserVncUrl } from "./url"

type DesktopRow = typeof desktop.$inferSelect
type AuditRow = typeof desktopAuditLog.$inferSelect
type SnapshotRow = typeof desktopSnapshot.$inferSelect

export type DesktopStatus =
  | "stopped"
  | "starting"
  | "running"
  | "paused"
  | "error"

export function normalizeStatus(value: string): DesktopStatus {
  if (value === "pausing") return "paused"
  if (value === "upgrading") return "starting"
  if (
    value === "stopped" ||
    value === "starting" ||
    value === "running" ||
    value === "paused" ||
    value === "error"
  ) {
    return value
  }
  return "stopped"
}

function normalizeSnapshotMode(value: string): "full" | "filesystem" {
  return value === "filesystem" ? "filesystem" : "full"
}

function appOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim() ?? ""
  if (raw === "") throw new Error("NEXT_PUBLIC_APP_URL is missing")
  return new URL(raw).origin
}

export function toDto(
  row: DesktopRow,
  takeoverByName: string | null = null,
  options?: { viewOnly?: boolean }
) {
  return {
    id: row.id,
    sandboxId: row.sandboxId,
    templateId: row.templateId,
    imageVersion: row.imageVersion,
    status: normalizeStatus(row.status),
    vncUrl: toBrowserVncUrl({
      storedUrl: row.vncUrl,
      desktopId: row.id,
      origin: appOrigin(),
      viewOnly: Boolean(options?.viewOnly),
      socketOrigin: realtimePublicOrigin(),
    }),
    takeoverActive: row.takeoverActive,
    takeoverByUserId: row.takeoverByUserId,
    takeoverByName,
    sharedWithOrg: row.sharedWithOrg,
    lastActiveAt: row.lastActiveAt ? row.lastActiveAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function toAuditDto(row: AuditRow) {
  return {
    id: row.id,
    actor: row.actor,
    tool: row.tool,
    summary: row.summary,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  }
}

export function toSnapshotDto(row: SnapshotRow) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    e2bSnapshotId: row.e2bSnapshotId,
    sourceSandboxId: row.sourceSandboxId,
    mode: normalizeSnapshotMode(row.mode),
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  }
}

export async function resolveTakeoverByName(
  userId: string | null
): Promise<string | null> {
  if (!userId) return null
  const [row] = await db
    .select({ name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1)
  return row?.name || row?.email || null
}

export async function listRecentAuditLogs(
  desktopId: string,
  retentionDays = 7,
  options?: { after?: Date; limit?: number }
) {
  const cutoff = new Date(Date.now() - retentionDays * 86_400_000)
  const limit = options?.limit ?? 50

  if (options?.after) {
    const rows = await db
      .select()
      .from(desktopAuditLog)
      .where(
        and(
          eq(desktopAuditLog.desktopId, desktopId),
          gte(desktopAuditLog.createdAt, cutoff),
          gt(desktopAuditLog.createdAt, options.after)
        )
      )
      .orderBy(asc(desktopAuditLog.createdAt))
      .limit(limit)
    return rows.map(toAuditDto)
  }

  const rows = await db
    .select()
    .from(desktopAuditLog)
    .where(
      and(
        eq(desktopAuditLog.desktopId, desktopId),
        gte(desktopAuditLog.createdAt, cutoff)
      )
    )
    .orderBy(desc(desktopAuditLog.createdAt))
    .limit(limit)
  return rows.map(toAuditDto)
}

export async function listSnapshotsForDesktop(desktopId: string) {
  const rows = await db
    .select()
    .from(desktopSnapshot)
    .where(eq(desktopSnapshot.desktopId, desktopId))
    .orderBy(desc(desktopSnapshot.createdAt))
  return rows.map(toSnapshotDto)
}

export async function touchDesktopInput(
  desktopId: string,
  at: Date
): Promise<void> {
  await db
    .update(desktop)
    .set({ lastActiveAt: at })
    .where(eq(desktop.id, desktopId))
}

export async function authorizeDesktopStream(
  viewerUserId: string,
  activeOrganizationId: string | null,
  requestedDesktopId?: string
): Promise<
  | {
      ok: true
      desktopId: string | null
      ownerUserId: string
      readOnly: boolean
    }
  | { ok: false; status: 403 | 404; code: string; message: string }
> {
  if (!requestedDesktopId) {
    const [own] = await db
      .select({
        id: desktop.id,
        takeoverActive: desktop.takeoverActive,
        takeoverByUserId: desktop.takeoverByUserId,
      })
      .from(desktop)
      .where(eq(desktop.userId, viewerUserId))
      .limit(1)
    const isOwnerHolding = Boolean(
      own?.takeoverActive && own.takeoverByUserId === viewerUserId
    )
    return {
      ok: true,
      desktopId: own?.id ?? null,
      ownerUserId: viewerUserId,
      readOnly: !isOwnerHolding,
    }
  }

  const [row] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.id, requestedDesktopId))
    .limit(1)

  if (!row) {
    return {
      ok: false,
      status: 404,
      code: "DESKTOP_NOT_FOUND",
      message: "Desktop not found.",
    }
  }

  if (row.userId === viewerUserId) {
    const isOwnerHolding = Boolean(
      row.takeoverActive && row.takeoverByUserId === viewerUserId
    )
    return {
      ok: true,
      desktopId: row.id,
      ownerUserId: viewerUserId,
      readOnly: !isOwnerHolding,
    }
  }

  if (!activeOrganizationId) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Select an organization to stream team desktops.",
    }
  }

  const [viewerMembership, ownerMembership] = await Promise.all([
    db
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, activeOrganizationId),
          eq(member.userId, viewerUserId)
        )
      )
      .limit(1),
    db
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, activeOrganizationId),
          eq(member.userId, row.userId)
        )
      )
      .limit(1),
  ])

  if (!viewerMembership[0] || !ownerMembership[0]) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Access denied for this desktop stream.",
    }
  }

  if (
    !decideTeammateDesktopAccess({
      viewerUserId,
      ownerUserId: row.userId,
      sharedWithOrg: row.sharedWithOrg,
    }).ok
  ) {
    return {
      ok: false,
      status: 403,
      code: "DESKTOP_PRIVATE",
      message: "This teammate's desktop is private.",
    }
  }

  const isViewerHolding = Boolean(
    row.takeoverActive && row.takeoverByUserId === viewerUserId
  )

  return {
    ok: true,
    desktopId: row.id,
    ownerUserId: row.userId,
    readOnly: !isViewerHolding,
  }
}

export async function getStreamSyncPayload(
  desktopId: string,
  ownerUserId: string,
  activeOrganizationId: string | null,
  readOnly: boolean,
  viewerUserId: string = ownerUserId
) {
  const [row] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.id, desktopId))
    .limit(1)

  if (!row) {
    return { desktop: null, auditLogs: [], snapshots: [], pendingHelp: [] }
  }

  const entitlement = await resolveUserEntitlements(
    ownerUserId,
    activeOrganizationId
  )
  const [takeoverByName, auditLogs, snapshots, pendingHelp] = await Promise.all(
    [
      resolveTakeoverByName(row.takeoverByUserId),
      listRecentAuditLogs(row.id, entitlement.limits.auditRetentionDays),
      listSnapshotsForDesktop(row.id),
      noticesForDesktop(row.id, {
        includeApproval: viewerUserId === ownerUserId,
      }),
    ]
  )

  return {
    desktop: toDto(row, takeoverByName, { viewOnly: readOnly }),
    auditLogs,
    snapshots,
    pendingHelp,
    entitlement: { usage: entitlement.usage },
  }
}
