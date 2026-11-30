import { createHash, randomBytes, randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"

import { env as publicEnv } from "@/env"
import { db } from "@/server/db"
import { desktop } from "@/server/db/schema"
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

import type { DesktopRecordDto, DesktopResponse, DesktopStatus } from "./model"

type DesktopRow = typeof desktop.$inferSelect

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
    lastActiveAt: row.lastActiveAt ? row.lastActiveAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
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

    if (sandboxId) {
      const live = await getSandbox(sandboxId)
      if (!live) {
        const created = await createSandbox({
          templateId: row.templateId,
          userId,
        })
        sandboxId = created.sandboxId
        domain = created.domain
      } else if (live.state === "paused") {
        const resumed = await resumeSandbox(sandboxId)
        sandboxId = resumed.sandboxId
        domain = resumed.domain
      }
    } else {
      const created = await createSandbox({
        templateId: row.templateId,
        userId,
      })
      sandboxId = created.sandboxId
      domain = created.domain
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

    return {
      ok: true,
      data: {
        desktop: toDto(updated),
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

    return {
      ok: true,
      data: {
        desktop: toDto(updated),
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
