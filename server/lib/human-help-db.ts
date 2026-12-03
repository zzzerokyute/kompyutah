import { randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"

import { db } from "@/server/db"
import { desktop, humanHelpRequest } from "@/server/db/schema"
import { env } from "@/server/env"
import {
  type HelpKind,
  type HelpRequest,
  type HelpStatus,
  isHelpKind,
  planHelpRequest,
} from "@/server/lib/human-help"

type DesktopHandle = {
  id: string
  sandboxId: string | null
  status: string
}

function parseStatus(value: string): HelpStatus | null {
  if (value === "pending" || value === "resolved" || value === "expired") {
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
    pageUrl: row.pageUrl,
    tabKey: row.tabKey,
    status,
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
      templateId: env.E2B_DESKTOP_TEMPLATE,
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

export async function saveHelpRequest(input: {
  userId: string
  kind: HelpKind
  reason: string | null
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
      pageUrl: planned.request.pageUrl,
      tabKey: planned.request.tabKey,
      status: planned.request.status,
      createdAt: planned.request.createdAt,
    })
  }
  return {
    request: planned.request,
    created: planned.created,
    auditSummary: planned.auditSummary,
    desktopId: row.id,
  }
}
