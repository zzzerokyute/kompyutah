import { randomUUID } from "node:crypto"
import { and, desc, eq, gte, isNotNull, ne, or } from "drizzle-orm"

import { db } from "@kompyutah/db"
import {
  desktop,
  desktopAuditLog,
  humanHelpRequest,
} from "@kompyutah/db/schema"

import { configuredDesktopTemplateId } from "./template-id"
import { publishDesktopFact } from "./facts"
import {
  type HelpApproval,
  type HelpKind,
  type HelpRequest,
  type HelpStatus,
  VAULT_APPROVAL_TTL_MS,
  isHelpKind,
  parseHelpApproval,
  planHelpRequest,
  publicHelpNotices,
} from "./human-help"

type DesktopHandle = {
  id: string
  sandboxId: string | null
  status: string
}

function parseStatus(value: string): HelpStatus | null {
  if (
    value === "pending" ||
    value === "resolved" ||
    value === "expired" ||
    value === "declined"
  ) {
    return value
  }
  return null
}

function toRequest(
  row: typeof humanHelpRequest.$inferSelect
): HelpRequest | null {
  const status = parseStatus(row.status)
  if (!status || !isHelpKind(row.kind)) return null
  return {
    id: row.id,
    desktopId: row.desktopId,
    userId: row.userId,
    kind: row.kind,
    reason: row.reason,
    approval: parseHelpApproval(row.approval),
    pageUrl: row.pageUrl,
    tabKey: row.tabKey,
    status,
    resolutionNote: row.resolutionNote,
    createdAt: row.createdAt,
  }
}

export async function ensureDesktopRow(userId: string): Promise<DesktopHandle> {
  const [existing] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)
  if (existing) {
    return {
      id: existing.id,
      sandboxId: existing.sandboxId,
      status: existing.status,
    }
  }

  const [inserted] = await db
    .insert(desktop)
    .values({
      id: randomUUID(),
      userId,
      templateId: configuredDesktopTemplateId(),
      status: "stopped",
    })
    .onConflictDoNothing({ target: desktop.userId })
    .returning()
  if (inserted) {
    return {
      id: inserted.id,
      sandboxId: inserted.sandboxId,
      status: inserted.status,
    }
  }

  const [again] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)
  if (!again) {
    throw new Error("Desktop row missing after insert")
  }
  return {
    id: again.id,
    sandboxId: again.sandboxId,
    status: again.status,
  }
}

export async function listHelpRequests(
  desktopId: string,
  status?: HelpStatus
): Promise<HelpRequest[]> {
  const rows = await db
    .select()
    .from(humanHelpRequest)
    .where(
      status
        ? and(
            eq(humanHelpRequest.desktopId, desktopId),
            eq(humanHelpRequest.status, status)
          )
        : eq(humanHelpRequest.desktopId, desktopId)
    )
  return rows.flatMap((row) => {
    const parsed = toRequest(row)
    return parsed ? [parsed] : []
  })
}

export async function countPendingHelp(desktopId: string): Promise<number> {
  const pending = await listHelpRequests(desktopId, "pending")
  return pending.length
}

async function recentHelpAudits(desktopId: string) {
  return db
    .select({
      tool: desktopAuditLog.tool,
      summary: desktopAuditLog.summary,
      createdAt: desktopAuditLog.createdAt,
    })
    .from(desktopAuditLog)
    .where(eq(desktopAuditLog.desktopId, desktopId))
    .orderBy(desc(desktopAuditLog.createdAt))
    .limit(40)
}

async function publishPendingHelp(desktopId: string): Promise<void> {
  const pending = await listHelpRequests(desktopId, "pending")
  const audits = await recentHelpAudits(desktopId)
  await publishDesktopFact({
    type: "help",
    desktopId,
    pending: publicHelpNotices(pending, audits),
  })
}

export async function noticesForDesktop(desktopId: string) {
  const pending = await listHelpRequests(desktopId, "pending")
  const audits = await recentHelpAudits(desktopId)
  return publicHelpNotices(pending, audits)
}

export async function settleHelpRow(input: {
  id: string
  desktopId: string
  status: "resolved" | "declined"
  note: string | null
}): Promise<HelpRequest | null> {
  const [row] = await db
    .update(humanHelpRequest)
    .set({ status: input.status, resolutionNote: input.note })
    .where(
      and(
        eq(humanHelpRequest.id, input.id),
        eq(humanHelpRequest.desktopId, input.desktopId),
        eq(humanHelpRequest.status, "pending"),
        input.status === "resolved"
          ? or(
              ne(humanHelpRequest.kind, "vault_approval"),
              isNotNull(humanHelpRequest.approval)
            )
          : undefined
      )
    )
    .returning()
  if (!row) return null
  await publishPendingHelp(row.desktopId)
  return toRequest(row)
}

/**
 * Spends one granted approval. It only matches the user and the exact request
 * digest it was granted for, once, within `VAULT_APPROVAL_TTL_MS` of the grant.
 */
export async function consumeVaultApproval(input: {
  userId: string
  approvalRequestId: string | undefined
  digest: string
  now?: Date
}): Promise<boolean> {
  if (!input.approvalRequestId) return false
  const now = input.now ?? new Date()
  const [consumed] = await db
    .update(humanHelpRequest)
    .set({ status: "expired" })
    .where(
      and(
        eq(humanHelpRequest.id, input.approvalRequestId),
        eq(humanHelpRequest.userId, input.userId),
        eq(humanHelpRequest.kind, "vault_approval"),
        eq(humanHelpRequest.status, "resolved"),
        eq(humanHelpRequest.tabKey, input.digest),
        isNotNull(humanHelpRequest.approval),
        gte(
          humanHelpRequest.updatedAt,
          new Date(now.getTime() - VAULT_APPROVAL_TTL_MS)
        )
      )
    )
    .returning({ id: humanHelpRequest.id })
  return Boolean(consumed)
}

export async function saveHelpRequest(input: {
  userId: string
  kind: HelpKind
  reason: string | null
  approval?: HelpApproval | null
  pageUrl: string
  tabKey: string
  now?: Date
}): Promise<{
  request: HelpRequest
  created: boolean
  auditSummary: string | null
  desktopId: string
}> {
  const row = await ensureDesktopRow(input.userId)
  const pending = await listHelpRequests(row.id, "pending")
  const planned = planHelpRequest({
    desktopId: row.id,
    userId: input.userId,
    kind: input.kind,
    reason: input.reason,
    approval: input.approval,
    pageUrl: input.pageUrl,
    tabKey: input.tabKey,
    pending,
    now: input.now ?? new Date(),
    newId: randomUUID(),
  })
  if (planned.created) {
    await db.insert(humanHelpRequest).values({
      id: planned.request.id,
      desktopId: planned.request.desktopId,
      userId: planned.request.userId,
      kind: planned.request.kind,
      reason: planned.request.reason,
      approval: planned.request.approval,
      pageUrl: planned.request.pageUrl,
      tabKey: planned.request.tabKey,
      status: planned.request.status,
      createdAt: planned.request.createdAt,
    })
  }
  await publishPendingHelp(row.id)
  return {
    request: planned.request,
    created: planned.created,
    auditSummary: planned.auditSummary,
    desktopId: row.id,
  }
}

export async function loadHelpContext(
  userId: string,
  requestId: string
): Promise<{
  desktop: DesktopHandle | null
  request: HelpRequest | null
  pending: HelpRequest[]
}> {
  const [existing] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)
  if (!existing) {
    return { desktop: null, request: null, pending: [] }
  }
  const pending = await listHelpRequests(existing.id, "pending")
  const [row] = await db
    .select()
    .from(humanHelpRequest)
    .where(
      and(
        eq(humanHelpRequest.id, requestId),
        eq(humanHelpRequest.desktopId, existing.id)
      )
    )
    .limit(1)
  return {
    desktop: {
      id: existing.id,
      sandboxId: existing.sandboxId,
      status: existing.status,
    },
    request: row ? toRequest(row) : null,
    pending,
  }
}

export async function setHelpStatus(
  id: string,
  status: HelpStatus
): Promise<void> {
  const [row] = await db
    .update(humanHelpRequest)
    .set({ status })
    .where(eq(humanHelpRequest.id, id))
    .returning({ desktopId: humanHelpRequest.desktopId })
  if (row) await publishPendingHelp(row.desktopId)
}
