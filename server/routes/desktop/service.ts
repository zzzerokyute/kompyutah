import { createHash, randomBytes, randomUUID } from "node:crypto"
import { desc, eq } from "drizzle-orm"

import { env as publicEnv } from "@/env"
import { db } from "@/server/db"
import { desktop, desktopAuditLog } from "@/server/db/schema"
import { env } from "@/server/env"
import {
  E2BError,
  buildVncUrl,
  createSandbox,
  getSandbox,
  isE2BConfigured,
  pauseSandbox,
  resumeSandbox,
} from "@/server/lib/e2b"

import type {
  AuditLogDto,
  DesktopRecordDto,
  DesktopResponse,
  DesktopStatus,
} from "./model"

type DesktopRow = typeof desktop.$inferSelect
type AuditRow = typeof desktopAuditLog.$inferSelect

function normalizeStatus(value: string): DesktopStatus {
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

function toDto(row: DesktopRow): DesktopRecordDto {
  return {
    id: row.id,
    sandboxId: row.sandboxId,
    templateId: row.templateId,
    status: normalizeStatus(row.status),
    vncUrl: row.vncUrl,
    mcpTokenPrefix: row.mcpTokenPrefix,
    takeoverActive: row.takeoverActive,
    lastActiveAt: row.lastActiveAt ? row.lastActiveAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function toAuditDto(row: AuditRow): AuditLogDto {
  return {
    id: row.id,
    actor: row.actor,
    tool: row.tool,
    summary: row.summary,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  }
}

function mcpEndpointUrl(): string {
  return `${publicEnv.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/api/mcp`
}

function generateToken() {
  const token = `kmpt_${randomBytes(24).toString("hex")}`
  const hash = createHash("sha256").update(token).digest("hex")
  const prefix = token.slice(0, 13)
  return { token, hash, prefix }
}

async function listRecentAuditLogs(desktopId: string): Promise<AuditLogDto[]> {
  const rows = await db
    .select()
    .from(desktopAuditLog)
    .where(eq(desktopAuditLog.desktopId, desktopId))
    .orderBy(desc(desktopAuditLog.createdAt))
    .limit(25)
  return rows.map(toAuditDto)
}

export async function recordAuditEvent(input: {
  desktopId: string
  userId: string
  actor: "agent" | "human" | "system"
  tool: string
  summary: string
  status?: "ok" | "blocked" | "error"
}): Promise<void> {
  await db.insert(desktopAuditLog).values({
    id: randomUUID(),
    desktopId: input.desktopId,
    userId: input.userId,
    actor: input.actor,
    tool: input.tool,
    summary: input.summary,
    status: input.status ?? "ok",
  })
}

export async function getDesktopForUser(
  userId: string
): Promise<DesktopResponse> {
  const runtimeConfigured = isE2BConfigured()
  const [existing] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)

  if (!existing) {
    return {
      desktop: null,
      auditLogs: [],
      runtimeConfigured,
      mcpUrl: mcpEndpointUrl(),
    }
  }

  let current = existing
  if (current.sandboxId && runtimeConfigured) {
    try {
      const live = await getSandbox(current.sandboxId)
      const nextStatus: DesktopStatus = live ? live.state : "stopped"
      const nextVncUrl = live
        ? (current.vncUrl ?? buildVncUrl(live.sandboxId))
        : null

      if (nextStatus !== current.status || nextVncUrl !== current.vncUrl) {
        const [synced] = await db
          .update(desktop)
          .set({
            status: nextStatus,
            vncUrl: nextVncUrl,
            ...(live ? { lastActiveAt: new Date() } : {}),
          })
          .where(eq(desktop.id, current.id))
          .returning()
        if (synced) current = synced
      }
    } catch {
      // Keep cached DB status when runtime polling fails transiently
    }
  }

  return {
    desktop: toDto(current),
    auditLogs: await listRecentAuditLogs(current.id),
    runtimeConfigured,
    mcpUrl: mcpEndpointUrl(),
  }
}

export async function startOrResumeDesktop(userId: string): Promise<
  | { ok: true; data: DesktopResponse }
  | {
      ok: false
      status: 502 | 503
      code: string
      message: string
    }
> {
  if (!isE2BConfigured()) {
    return {
      ok: false,
      status: 503,
      code: "E2B_NOT_CONFIGURED",
      message:
        "E2B runtime is not configured. Set E2B_API_URL and E2B_API_KEY (see infra/e2b/README.md).",
    }
  }

  let [row] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)

  let initialMcpToken: string | null = null

  if (!row) {
    const generated = generateToken()
    initialMcpToken = generated.token
    const [inserted] = await db
      .insert(desktop)
      .values({
        id: randomUUID(),
        userId,
        templateId: env.E2B_DESKTOP_TEMPLATE,
        status: "starting",
        mcpTokenHash: generated.hash,
        mcpTokenPrefix: generated.prefix,
      })
      .returning()
    row = inserted
  } else {
    const [marking] = await db
      .update(desktop)
      .set({ status: "starting" })
      .where(eq(desktop.id, row.id))
      .returning()
    if (marking) row = marking
  }

  try {
    let sandboxId = row.sandboxId
    let domain: string | undefined
    let actionLabel = "attached running desktop"

    if (sandboxId) {
      const live = await getSandbox(sandboxId)
      if (!live) {
        const created = await createSandbox({
          templateId: row.templateId,
          userId,
        })
        sandboxId = created.sandboxId
        domain = created.domain
        actionLabel = `provisioned desktop (${sandboxId})`
      } else if (live.state === "paused") {
        const resumed = await resumeSandbox(sandboxId)
        sandboxId = resumed.sandboxId
        domain = resumed.domain
        actionLabel = `resumed desktop (${sandboxId})`
      }
    } else {
      const created = await createSandbox({
        templateId: row.templateId,
        userId,
      })
      sandboxId = created.sandboxId
      domain = created.domain
      actionLabel = `provisioned desktop (${sandboxId})`
    }

    const vncUrl = buildVncUrl(sandboxId, domain) ?? row.vncUrl

    const [updated] = await db
      .update(desktop)
      .set({
        sandboxId,
        status: "running",
        vncUrl,
        lastActiveAt: new Date(),
      })
      .where(eq(desktop.id, row.id))
      .returning()

    await recordAuditEvent({
      desktopId: updated.id,
      userId,
      actor: "system",
      tool: "desktop.start",
      summary: actionLabel,
    })

    return {
      ok: true,
      data: {
        desktop: toDto(updated),
        auditLogs: await listRecentAuditLogs(updated.id),
        runtimeConfigured: true,
        mcpUrl: mcpEndpointUrl(),
        initialMcpToken,
      },
    }
  } catch (error) {
    await db
      .update(desktop)
      .set({ status: "error" })
      .where(eq(desktop.id, row.id))

    const message =
      error instanceof Error ? error.message : "Failed to reach E2B runtime"
    const code = error instanceof E2BError ? error.code : "E2B_UNAVAILABLE"

    await recordAuditEvent({
      desktopId: row.id,
      userId,
      actor: "system",
      tool: "desktop.start",
      summary: message,
      status: "error",
    })

    return {
      ok: false,
      status: 502,
      code,
      message,
    }
  }
}

export async function pauseDesktop(userId: string): Promise<
  | { ok: true; data: DesktopResponse }
  | {
      ok: false
      status: 404 | 502 | 503
      code: string
      message: string
    }
> {
  if (!isE2BConfigured()) {
    return {
      ok: false,
      status: 503,
      code: "E2B_NOT_CONFIGURED",
      message:
        "E2B runtime is not configured. Set E2B_API_URL and E2B_API_KEY (see infra/e2b/README.md).",
    }
  }

  const [row] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)

  if (!row || !row.sandboxId) {
    return {
      ok: false,
      status: 404,
      code: "DESKTOP_NOT_FOUND",
      message: "No active desktop to pause.",
    }
  }

  try {
    await pauseSandbox(row.sandboxId)

    const [updated] = await db
      .update(desktop)
      .set({
        status: "paused",
        lastActiveAt: new Date(),
      })
      .where(eq(desktop.id, row.id))
      .returning()

    await recordAuditEvent({
      desktopId: updated.id,
      userId,
      actor: "human",
      tool: "desktop.pause",
      summary: `paused desktop (${row.sandboxId})`,
    })

    return {
      ok: true,
      data: {
        desktop: toDto(updated),
        auditLogs: await listRecentAuditLogs(updated.id),
        runtimeConfigured: true,
        mcpUrl: mcpEndpointUrl(),
      },
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to pause desktop"
    const code = error instanceof E2BError ? error.code : "E2B_UNAVAILABLE"

    return {
      ok: false,
      status: 502,
      code,
      message,
    }
  }
}

export async function setTakeoverState(
  userId: string,
  active: boolean
): Promise<DesktopResponse> {
  let [row] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)

  if (!row) {
    const [inserted] = await db
      .insert(desktop)
      .values({
        id: randomUUID(),
        userId,
        templateId: env.E2B_DESKTOP_TEMPLATE,
        status: "stopped",
        takeoverActive: active,
      })
      .returning()
    row = inserted
  } else {
    const [updated] = await db
      .update(desktop)
      .set({ takeoverActive: active })
      .where(eq(desktop.id, row.id))
      .returning()
    if (updated) row = updated
  }

  await recordAuditEvent({
    desktopId: row.id,
    userId,
    actor: "human",
    tool: active ? "human.takeover" : "human.release",
    summary: active
      ? "human took control — agent mutations paused"
      : "human released control — agent ready",
  })

  return {
    desktop: toDto(row),
    auditLogs: await listRecentAuditLogs(row.id),
    runtimeConfigured: isE2BConfigured(),
    mcpUrl: mcpEndpointUrl(),
  }
}

export async function rotateMcpToken(userId: string): Promise<{
  token: string
  prefix: string
  mcpUrl: string
}> {
  const { token, hash, prefix } = generateToken()

  await db
    .insert(desktop)
    .values({
      id: randomUUID(),
      userId,
      templateId: env.E2B_DESKTOP_TEMPLATE,
      status: "stopped",
      mcpTokenHash: hash,
      mcpTokenPrefix: prefix,
    })
    .onConflictDoUpdate({
      target: desktop.userId,
      set: {
        mcpTokenHash: hash,
        mcpTokenPrefix: prefix,
      },
    })

  return {
    token,
    prefix,
    mcpUrl: mcpEndpointUrl(),
  }
}
