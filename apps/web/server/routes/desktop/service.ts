import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { and, asc, count, eq, inArray, lt, ne, or, sql } from "drizzle-orm"

import { env as publicEnv } from "@/env"
import { mcpEndpoint } from "@/lib/mcp-path"
import { SETTINGS_BILLING_ENABLED } from "@/lib/settings-billing"
import { db } from "@/server/db"
import {
  desktop,
  desktopAuditLog,
  desktopSnapshot,
  member,
  organization,
  user,
} from "@kompyutah/db/schema"
import {
  boundReason,
  canSettleHelp,
  decideTeammateDesktopAccess,
  declinedHelpAudit,
  formatHeldDuration,
  listHelpRequests,
  listRecentAuditLogs,
  listSnapshotsForDesktop,
  normalizeStatus,
  noticesForDesktop,
  publishDesktopFact,
  resolvedHelpAudit,
  resolveTakeoverByName,
  settleHelpRow,
  toAuditDto,
  toDto,
  toSnapshotDto,
} from "@kompyutah/desktop/server"
import {
  activityTouchesDesktop,
  admitRunningDesktop,
  DESKTOP_TRANSITION_GRACE_MS,
  desktopSessionEndsAt,
  desktopSessionLimitSeconds,
  parseMemAvailableMib,
  reconcileDesktopStatus,
  shouldStopDuringReconcile,
  desktopFieldsAfterStop,
  snapshotRowAfterDelete,
} from "@/server/lib/desktop-lifecycle"
import { latestDesktopRelease } from "@kompyutah/domain"
import { replaceDesktopSandbox } from "@kompyutah/guest"
import { env } from "@/server/env"
import {
  reportedVncPort,
  vncUrlForPort,
} from "@/server/lib/desktop-runtime/vnc-port"
import {
  DesktopRuntimeError,
  getDesktopRuntime,
} from "@/server/lib/desktop-runtime"
import type { ObservedSandbox } from "@/server/lib/desktop-runtime"
import { hostMayStillBeWorking } from "@/server/lib/desktop-runtime/host-rpc-outcome"
import {
  configuredDesktopTemplateId,
  resolveOrgEntitlement,
  resolveUserEntitlements,
} from "@kompyutah/desktop/server"

import type {
  AuditLogDto,
  DesktopOwnerDto,
  DesktopRecordDto,
  DesktopResponse,
  SnapshotDto,
  TeamDesktopsResponse,
  TeamMemberDesktopDto,
  ViewerRole,
} from "./model"
import {
  claimDesktopUpgrade,
  desktopUpdateOffer,
  imageVersionAfterBoot,
  imageVersionAfterRestore,
  isNewerImage,
  sessionEndsAtDuringUpgrade,
  upgradeClaimHeld,
  UPGRADING,
} from "./upgrade-state"

type DesktopRow = typeof desktop.$inferSelect

const UPGRADE_IN_PROGRESS = {
  ok: false,
  status: 409,
  code: "DESKTOP_UPGRADE_IN_PROGRESS",
  message: "Desktop is updating. Try again when the update finishes.",
} as const

const DESKTOP_BUSY = {
  ok: false,
  status: 409,
  code: "DESKTOP_BUSY",
  message: "Desktop is starting or pausing. Try again in a moment.",
} as const

function runtimeFailureStatus(error: unknown): 502 | 503 {
  return error instanceof DesktopRuntimeError && error.status === 503
    ? 503
    : 502
}

function parseRole(roleValue: string | null | undefined): ViewerRole {
  if (!roleValue) return "member"
  const roles = roleValue.split(",").map((part) => part.trim())
  if (roles.includes("owner")) return "owner"
  if (roles.includes("admin")) return "admin"
  return "member"
}

function mcpEndpointUrl(): string {
  return mcpEndpoint(publicEnv.NEXT_PUBLIC_APP_URL)
}

async function getDesktopOwner(userId: string): Promise<DesktopOwnerDto> {
  const [row] = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1)
  if (!row) {
    return { id: userId, name: "user", email: "" }
  }
  return row
}

export async function recordAuditEvent(input: {
  desktopId: string
  userId: string
  actor: "agent" | "human" | "system"
  tool: string
  summary: string
  status?: "ok" | "blocked" | "error"
}): Promise<AuditLogDto> {
  const [inserted] = await db
    .insert(desktopAuditLog)
    .values({
      id: randomUUID(),
      desktopId: input.desktopId,
      userId: input.userId,
      actor: input.actor,
      tool: input.tool,
      summary: input.summary,
      status: input.status ?? "ok",
    })
    .returning()

  const entry = toAuditDto(inserted)
  await publishDesktopFact({
    type: "audit",
    desktopId: input.desktopId,
    entry,
  })
  if (activityTouchesDesktop(input.actor)) {
    await db
      .update(desktop)
      .set({
        lastActiveAt: new Date(),
        updatedAt: sql`${desktop.updatedAt}`,
      })
      .where(eq(desktop.id, input.desktopId))
  }
  return entry
}

async function pendingHelpFor(
  desktopId: string,
  options: { includeApproval?: boolean } = {}
) {
  return noticesForDesktop(desktopId, options)
}

async function emitDesktopState(row: DesktopRow): Promise<DesktopRecordDto> {
  const takeoverByName = await resolveTakeoverByName(row.takeoverByUserId)
  const dto = toDto(row, takeoverByName)
  await publishDesktopFact({
    type: "desktop",
    desktopId: row.id,
    desktop: dto,
  })
  return dto
}

function imageUpdateFor(row: DesktopRow | null) {
  return desktopUpdateOffer({
    row,
    runtimeCanUpgrade: Boolean(getDesktopRuntime().upgrade),
    latestVersion: process.env.DESKTOP_IMAGE_VERSION,
  })
}

async function hostStateAfterUpgrade(
  row: DesktopRow,
  sandboxId: string
): Promise<Pick<DesktopRow, "status" | "vncUrl" | "vncPort">> {
  const runtime = getDesktopRuntime()
  const { status, clearVnc } = reconcileDesktopStatus({
    dbStatus: row.status,
    hasSandboxId: true,
    observed: await runtime.observe(sandboxId),
  })
  if (clearVnc) return { status, vncUrl: null, vncPort: row.vncPort }
  const live = await runtime.resume(sandboxId)
  const vncPort = reportedVncPort(row.vncPort, live.vncPort)
  return {
    status,
    vncPort,
    vncUrl: vncUrlForPort(
      vncPort,
      null,
      (port) => runtime.vncUrl(sandboxId, undefined, { port }),
      () => runtime.vncUrl(sandboxId, undefined)
    ),
  }
}

async function settleUpgrade(
  row: DesktopRow,
  input: { summary: string; whenHostIsSilent: "error" | "keep-claim" }
): Promise<DesktopRow> {
  if (!row.sandboxId) return row
  let next: Pick<DesktopRow, "status" | "vncUrl" | "vncPort">
  try {
    next = await hostStateAfterUpgrade(row, row.sandboxId)
  } catch {
    if (input.whenHostIsSilent === "keep-claim") return row
    next = { status: "error", vncUrl: null, vncPort: row.vncPort }
  }
  const [settled] = await db
    .update(desktop)
    .set(next)
    .where(and(eq(desktop.id, row.id), eq(desktop.status, UPGRADING)))
    .returning()
  if (!settled) return row
  await recordAuditEvent({
    desktopId: row.id,
    userId: row.userId,
    actor: "system",
    tool: "desktop.upgrade",
    summary: input.summary,
    status: "error",
  })
  await emitDesktopState(settled)
  return settled
}

async function releaseExpiredUpgrade(row: DesktopRow): Promise<DesktopRow> {
  if (row.status !== UPGRADING || upgradeClaimHeld(row, new Date())) return row
  return settleUpgrade(row, {
    summary: "desktop update did not report a result; the claim expired",
    whenHostIsSilent: "keep-claim",
  })
}

async function admitDesktopBoot(
  row: DesktopRow | undefined
): Promise<
  | { ok: true }
  | { ok: false; status: 503; code: "DESKTOP_AT_CAPACITY"; message: string }
> {
  const runtime = getDesktopRuntime()
  const live = inArray(desktop.status, ["running", "starting", UPGRADING])
  const [counted] = await db
    .select({ n: count() })
    .from(desktop)
    .where(row ? and(live, ne(desktop.id, row.id)) : live)
  let memAvailableMib: number | null = null
  const headroomMib =
    runtime.kind === "microsandbox" ? env.DESKTOP_MEMORY_HEADROOM_MIB : 0
  if (headroomMib > 0) {
    try {
      memAvailableMib = parseMemAvailableMib(
        readFileSync("/proc/meminfo", "utf8")
      )
    } catch {
      memAvailableMib = null
    }
  }
  const admission = admitRunningDesktop({
    alreadyRunning: false,
    otherLive: Number(counted?.n ?? 0),
    cap: env.DESKTOP_MAX_RUNNING,
    memAvailableMib,
    vmMemoryMib: env.MICROSANDBOX_DESKTOP_MEMORY_MIB,
    headroomMib,
  })
  if (admission.ok) return { ok: true }
  return {
    ok: false,
    status: 503,
    code: "DESKTOP_AT_CAPACITY",
    message: admission.message,
  }
}

async function hostIsRunning(sandboxId: string): Promise<boolean> {
  try {
    return (await getDesktopRuntime().observe(sandboxId)) === "running"
  } catch {
    return false
  }
}

async function syncSandboxStatus(current: DesktopRow): Promise<DesktopRow> {
  const runtime = getDesktopRuntime()
  if (!runtime.isConfigured()) return current
  if (current.status === UPGRADING) return releaseExpiredUpgrade(current)

  let observed: ObservedSandbox | null = null
  if (current.sandboxId) {
    try {
      observed = await runtime.observe(current.sandboxId)
      if (shouldStopDuringReconcile(observed, runtime.kind)) {
        await runtime.pause(current.sandboxId)
        observed = await runtime.observe(current.sandboxId)
      }
    } catch {
      return current
    }
  }

  const next = reconcileDesktopStatus({
    dbStatus: current.status,
    hasSandboxId: Boolean(current.sandboxId),
    observed,
    updatedAt: current.updatedAt,
    now: new Date(),
  })
  let nextVncUrl: string | null = null
  if (!next.clearVnc && current.sandboxId) {
    const sandboxId = current.sandboxId
    nextVncUrl = vncUrlForPort(
      current.vncPort,
      current.vncUrl,
      (port) => runtime.vncUrl(sandboxId, undefined, { port }),
      () => runtime.vncUrl(sandboxId, undefined)
    )
  }

  if (next.status === current.status && nextVncUrl === current.vncUrl) {
    return current
  }

  const [synced] = await db
    .update(desktop)
    .set({
      status: next.status,
      vncUrl: nextVncUrl,
    })
    .where(and(eq(desktop.id, current.id), eq(desktop.status, current.status)))
    .returning()
  if (!synced) return current
  await emitDesktopState(synced)
  return synced
}

async function buildOwnerDesktopResponse(
  row: DesktopRow | null,
  userId: string,
  activeOrganizationId?: string | null
): Promise<DesktopResponse> {
  const runtimeConfigured = getDesktopRuntime().isConfigured()
  const [entitlement, owner] = await Promise.all([
    resolveUserEntitlements(userId, activeOrganizationId),
    getDesktopOwner(userId),
  ])

  if (!row) {
    return {
      desktop: null,
      auditLogs: [],
      snapshots: [],
      entitlement,
      runtimeConfigured,
      mcpUrl: mcpEndpointUrl(),
      owner,
      viewerRole: "owner",
      readOnly: true,
      canTakeover: true,
      pendingHelp: [],
      imageUpdate: imageUpdateFor(null),
    }
  }

  const isOwnerHolding = Boolean(
    row.takeoverActive && row.takeoverByUserId === userId
  )
  const readOnly = !isOwnerHolding

  const [takeoverByName, auditLogs, snapshots, pendingHelp] = await Promise.all(
    [
      resolveTakeoverByName(row.takeoverByUserId),
      listRecentAuditLogs(row.id, entitlement.limits.auditRetentionDays),
      listSnapshotsForDesktop(row.id),
      pendingHelpFor(row.id),
    ]
  )

  return {
    desktop: toDto(row, takeoverByName, { viewOnly: readOnly }),
    auditLogs,
    snapshots,
    entitlement,
    runtimeConfigured,
    mcpUrl: mcpEndpointUrl(),
    owner,
    viewerRole: "owner",
    readOnly,
    canTakeover: true,
    pendingHelp,
    imageUpdate: imageUpdateFor(row),
  }
}

export async function getDesktopForUser(
  userId: string,
  activeOrganizationId?: string | null
): Promise<DesktopResponse> {
  const [existing] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)

  if (!existing) {
    return buildOwnerDesktopResponse(null, userId, activeOrganizationId)
  }

  const current = await syncSandboxStatus(existing)
  return buildOwnerDesktopResponse(current, userId, activeOrganizationId)
}

const LOCAL_HOST_ID = "local"

export async function startOrResumeDesktop(
  userId: string,
  activeOrganizationId?: string | null,
  options?: { shorterSessionSeconds?: number | null }
): Promise<
  | { ok: true; data: DesktopResponse }
  | {
      ok: false
      status: 409 | 502 | 503
      code: string
      message: string
    }
> {
  const runtime = getDesktopRuntime()
  if (!runtime.isConfigured()) {
    return { ok: false, ...runtime.notConfigured }
  }

  const entitlement = await resolveUserEntitlements(
    userId,
    activeOrganizationId
  )
  const timeoutSeconds = entitlement.limits.sandboxTimeoutSeconds
  const sessionSeconds = desktopSessionLimitSeconds(
    timeoutSeconds,
    options?.shorterSessionSeconds
  )

  let [row] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)

  if (row) row = await releaseExpiredUpgrade(row)
  if (row?.status === UPGRADING) return UPGRADE_IN_PROGRESS

  if (!row?.sandboxId || !(await hostIsRunning(row.sandboxId))) {
    const admission = await admitDesktopBoot(row)
    if (!admission.ok) return admission
  }

  if (!row) {
    const [inserted] = await db
      .insert(desktop)
      .values({
        id: randomUUID(),
        userId,
        hostId: LOCAL_HOST_ID,
        templateId: configuredDesktopTemplateId(),
        imageVersion: latestDesktopRelease(process.env.DESKTOP_IMAGE_VERSION)
          .version,
        status: "starting",
      })
      .returning()
    row = inserted
  } else {
    const staleBefore = new Date(Date.now() - DESKTOP_TRANSITION_GRACE_MS)
    const [marking] = await db
      .update(desktop)
      .set({
        status: "starting",
        updatedAt: new Date(),
        hostId: sql`coalesce(${desktop.hostId}, ${LOCAL_HOST_ID})`,
      })
      .where(
        and(
          eq(desktop.id, row.id),
          ne(desktop.status, UPGRADING),
          or(ne(desktop.status, "starting"), lt(desktop.updatedAt, staleBefore))
        )
      )
      .returning()
    if (!marking) {
      return {
        ok: false,
        status: 409,
        code: "DESKTOP_ALREADY_STARTING",
        message: "Desktop is already starting.",
      }
    }
    row = marking
  }

  try {
    let sandboxId = row.sandboxId
    let domain: string | undefined
    let vncPort = row.vncPort
    let actionLabel = "attached running desktop"
    let booted = false

    if (sandboxId) {
      const live = await runtime.get(sandboxId)
      if (!live || live.state === "paused") {
        booted = true
        const resumed = await runtime.resume(sandboxId, timeoutSeconds)
        sandboxId = resumed.sandboxId
        domain = resumed.domain
        vncPort = reportedVncPort(vncPort, resumed.vncPort)
        actionLabel = resumed.bootReason
          ? `resumed desktop (${sandboxId}): ${resumed.bootReason}`
          : `resumed desktop (${sandboxId})`
      }
    } else {
      booted = true
      const created = await runtime.create({
        templateId: row.templateId,
        userId,
        timeoutSeconds,
      })
      sandboxId = created.sandboxId
      domain = created.domain
      vncPort = reportedVncPort(vncPort, created.vncPort)
      actionLabel = `provisioned desktop (${sandboxId})`
    }

    const vncUrl = vncUrlForPort(
      vncPort,
      row.vncUrl,
      (port) => runtime.vncUrl(sandboxId, domain, { port }),
      () => runtime.vncUrl(sandboxId, domain)
    )

    // The session limit counts from this boot. Attaching to a guest that is
    // already running keeps its deadline, so pressing start cannot extend it.
    const now = new Date()
    const sessionEndsAt =
      booted || row.sessionEndsAt === null
        ? desktopSessionEndsAt(now, sessionSeconds)
        : row.sessionEndsAt

    const [updated] = await db
      .update(desktop)
      .set({
        sandboxId,
        status: "running",
        vncUrl,
        vncPort,
        lastActiveAt: now,
        sessionEndsAt,
        imageVersion: imageVersionAfterBoot({
          provisioned: row.sandboxId === null,
          recorded: row.imageVersion,
          latest: latestDesktopRelease(process.env.DESKTOP_IMAGE_VERSION)
            .version,
        }),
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
    await emitDesktopState(updated)

    return {
      ok: true,
      data: await buildOwnerDesktopResponse(
        updated,
        userId,
        activeOrganizationId
      ),
    }
  } catch (error) {
    const [errored] = await db
      .update(desktop)
      .set({ status: "error" })
      .where(eq(desktop.id, row.id))
      .returning()

    const message =
      error instanceof Error
        ? error.message
        : "Failed to reach the desktop runtime"
    const code =
      error instanceof DesktopRuntimeError
        ? error.code
        : "DESKTOP_RUNTIME_UNAVAILABLE"

    await recordAuditEvent({
      desktopId: row.id,
      userId,
      actor: "system",
      tool: "desktop.start",
      summary: message,
      status: "error",
    })
    if (errored) {
      await emitDesktopState(errored)
    }

    return {
      ok: false,
      status: runtimeFailureStatus(error),
      code,
      message,
    }
  }
}

export async function pauseDesktop(
  userId: string,
  activeOrganizationId?: string | null,
  options?: { actor?: "human" | "system"; tool?: string; summary?: string }
): Promise<
  | { ok: true; data: DesktopResponse }
  | {
      ok: false
      status: 404 | 409 | 502 | 503
      code: string
      message: string
    }
> {
  const runtime = getDesktopRuntime()
  if (!runtime.isConfigured()) {
    return { ok: false, ...runtime.notConfigured }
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

  if ((await releaseExpiredUpgrade(row)).status === UPGRADING) {
    return UPGRADE_IN_PROGRESS
  }

  const [marked] = await db
    .update(desktop)
    .set({ status: "pausing", vncUrl: null })
    .where(and(eq(desktop.id, row.id), ne(desktop.status, UPGRADING)))
    .returning()
  if (!marked) return UPGRADE_IN_PROGRESS
  await emitDesktopState(marked)

  try {
    await runtime.pause(row.sandboxId)

    const actor = options?.actor ?? "human"
    const [updated] = await db
      .update(desktop)
      .set({
        status: "paused",
        vncUrl: null,
        ...(actor === "human" ? { lastActiveAt: new Date() } : {}),
      })
      .where(eq(desktop.id, row.id))
      .returning()

    await recordAuditEvent({
      desktopId: updated.id,
      userId,
      actor,
      tool: options?.tool ?? "desktop.pause",
      summary: options?.summary ?? `paused desktop (${row.sandboxId})`,
    })
    await emitDesktopState(updated)

    return {
      ok: true,
      data: await buildOwnerDesktopResponse(
        updated,
        userId,
        activeOrganizationId
      ),
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to pause desktop"
    const code =
      error instanceof DesktopRuntimeError
        ? error.code
        : "DESKTOP_RUNTIME_UNAVAILABLE"

    try {
      const observed = await runtime.observe(row.sandboxId)
      if (
        observed === "stopped" ||
        observed === "crashed" ||
        observed === "paused" ||
        observed === "missing"
      ) {
        const [settled] = await db
          .update(desktop)
          .set({ status: "paused", vncUrl: null })
          .where(eq(desktop.id, row.id))
          .returning()
        if (settled) await emitDesktopState(settled)
      }
    } catch {
      // Leave `pausing` so the next reconcile can map a crashed stop to paused.
    }

    return {
      ok: false,
      status: runtimeFailureStatus(error),
      code,
      message,
    }
  }
}

export async function upgradeDesktop(
  userId: string,
  activeOrganizationId?: string | null,
  options?: { shorterSessionSeconds?: number | null }
): Promise<
  | { ok: true; data: DesktopResponse }
  | {
      ok: false
      status: 404 | 409 | 501 | 502 | 503
      code: string
      message: string
    }
> {
  const runtime = getDesktopRuntime()
  if (!runtime.isConfigured()) {
    return { ok: false, ...runtime.notConfigured }
  }
  if (!runtime.upgrade) {
    return {
      ok: false,
      status: 501,
      code: "DESKTOP_UPGRADE_UNSUPPORTED",
      message: "This desktop runtime does not support image upgrades.",
    }
  }

  let [row] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)

  if (!row || !row.sandboxId) {
    return {
      ok: false,
      status: 404,
      code: "DESKTOP_NOT_FOUND",
      message: "No active desktop sandbox to upgrade.",
    }
  }

  const sandboxId = row.sandboxId
  row = await releaseExpiredUpgrade(row)
  if (row.status === UPGRADING) return UPGRADE_IN_PROGRESS

  const latest = latestDesktopRelease(process.env.DESKTOP_IMAGE_VERSION)
  const previousVersion = row.imageVersion
  if (!isNewerImage(latest.version, previousVersion)) {
    return {
      ok: false,
      status: 409,
      code: "DESKTOP_ALREADY_LATEST",
      message: `Desktop is already on v${previousVersion}.`,
    }
  }

  const entitlement = await resolveUserEntitlements(
    userId,
    activeOrganizationId
  )
  const sessionSeconds = desktopSessionLimitSeconds(
    entitlement.limits.sandboxTimeoutSeconds,
    options?.shorterSessionSeconds
  )
  const claimedAt = new Date()
  const claimed = await claimDesktopUpgrade(db, row, {
    now: claimedAt,
    sessionEndsAt: sessionEndsAtDuringUpgrade(row, claimedAt, sessionSeconds),
  })
  if (!claimed) {
    return row.status === "starting" || row.status === "pausing"
      ? DESKTOP_BUSY
      : UPGRADE_IN_PROGRESS
  }

  try {
    if (!(await hostIsRunning(sandboxId))) {
      const admission = await admitDesktopBoot(claimed)
      if (!admission.ok) {
        await db
          .update(desktop)
          .set({ status: row.status, vncUrl: row.vncUrl })
          .where(and(eq(desktop.id, row.id), eq(desktop.status, UPGRADING)))
        return admission
      }
    }
    await emitDesktopState(claimed)

    const upgraded = await runtime.upgrade(sandboxId, row.id)

    const existingSnapshots = await db
      .select()
      .from(desktopSnapshot)
      .where(eq(desktopSnapshot.desktopId, row.id))
    for (const snap of existingSnapshots) {
      try {
        await runtime.deleteSnapshot(snap.e2bSnapshotId)
      } catch {
        // Best-effort cleanup of checkpoints tied to the previous OS rootfs.
      }
    }
    if (existingSnapshots.length > 0) {
      await db
        .delete(desktopSnapshot)
        .where(eq(desktopSnapshot.desktopId, row.id))
    }

    const vncPort = reportedVncPort(row.vncPort, upgraded.vncPort)
    const nextVncUrl = vncUrlForPort(
      vncPort,
      null,
      (port) => runtime.vncUrl(upgraded.sandboxId, undefined, { port }),
      () => runtime.vncUrl(upgraded.sandboxId, undefined)
    )

    const [updated] = await db
      .update(desktop)
      .set({
        sandboxId: upgraded.sandboxId,
        imageVersion: latest.version,
        status: "running",
        vncPort,
        vncUrl: nextVncUrl,
        takeoverActive: false,
        takeoverByUserId: null,
        lastActiveAt: new Date(),
        sessionEndsAt: desktopSessionEndsAt(new Date(), sessionSeconds),
      })
      .where(eq(desktop.id, row.id))
      .returning()

    await recordAuditEvent({
      desktopId: updated.id,
      userId,
      actor: "system",
      tool: "desktop.upgrade",
      summary: `upgraded desktop from v${previousVersion} to v${latest.version}`,
    })
    await emitDesktopState(updated)

    return {
      ok: true,
      data: await buildOwnerDesktopResponse(
        updated,
        userId,
        activeOrganizationId
      ),
    }
  } catch (error) {
    if (hostMayStillBeWorking(error)) {
      const message =
        "The update did not report a result in time. It may still finish. Your files are kept."
      await recordAuditEvent({
        desktopId: row.id,
        userId,
        actor: "system",
        tool: "desktop.upgrade",
        summary: message,
        status: "error",
      })
      return {
        ok: false,
        status: 503,
        code: "DESKTOP_UPGRADE_UNCONFIRMED",
        message,
      }
    }
    const message =
      error instanceof Error ? error.message : "Failed to upgrade desktop"
    await settleUpgrade(claimed, {
      summary: `update to v${latest.version} failed: ${message}`,
      whenHostIsSilent: "error",
    })
    const code =
      error instanceof DesktopRuntimeError
        ? error.code
        : "DESKTOP_UPGRADE_FAILED"
    const status =
      error instanceof DesktopRuntimeError &&
      (error.status === 501 || error.status === 503)
        ? error.status
        : 502
    return {
      ok: false,
      status,
      code,
      message,
    }
  }
}

export async function terminateDesktop(
  userId: string,
  activeOrganizationId?: string | null
): Promise<
  | { ok: true; data: DesktopResponse }
  | {
      ok: false
      status: 404 | 409 | 502 | 503
      code: string
      message: string
    }
> {
  const runtime = getDesktopRuntime()
  if (!runtime.isConfigured()) {
    return { ok: false, ...runtime.notConfigured }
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
      message: "No active desktop sandbox to terminate.",
    }
  }

  if ((await releaseExpiredUpgrade(row)).status === UPGRADING) {
    return UPGRADE_IN_PROGRESS
  }

  const previousSandboxId = row.sandboxId

  try {
    await runtime.kill(previousSandboxId, row.id)

    const [updated] = await db
      .update(desktop)
      .set({
        ...(runtime.kind === "microsandbox"
          ? desktopFieldsAfterStop(previousSandboxId)
          : {
              sandboxId: null,
              vncUrl: null,
              status: "stopped" as const,
              takeoverActive: false,
              takeoverByUserId: null,
            }),
        lastActiveAt: new Date(),
      })
      .where(eq(desktop.id, row.id))
      .returning()

    await recordAuditEvent({
      desktopId: updated.id,
      userId,
      actor: "human",
      tool: "desktop.terminate",
      summary: `terminated desktop (${previousSandboxId})`,
    })
    await emitDesktopState(updated)

    return {
      ok: true,
      data: await buildOwnerDesktopResponse(
        updated,
        userId,
        activeOrganizationId
      ),
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to terminate desktop"
    const code =
      error instanceof DesktopRuntimeError
        ? error.code
        : "DESKTOP_RUNTIME_UNAVAILABLE"

    return {
      ok: false,
      status: runtimeFailureStatus(error),
      code,
      message,
    }
  }
}

export async function setTakeoverState(
  userId: string,
  active: boolean,
  activeOrganizationId?: string | null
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
        templateId: configuredDesktopTemplateId(),
        status: "stopped",
        takeoverActive: active,
        takeoverByUserId: active ? userId : null,
      })
      .returning()
    row = inserted
  } else {
    const [updated] = await db
      .update(desktop)
      .set({
        takeoverActive: active,
        takeoverByUserId: active ? userId : null,
      })
      .where(eq(desktop.id, row.id))
      .returning()
    if (updated) row = updated
  }

  await Promise.all([
    recordAuditEvent({
      desktopId: row.id,
      userId,
      actor: "human",
      tool: active ? "human.takeover" : "human.release",
      summary: active
        ? "human took control — agent mutations paused"
        : "human released control — agent ready",
    }),
    emitDesktopState(row),
  ])

  return buildOwnerDesktopResponse(row, userId, activeOrganizationId)
}

export async function settleDesktopHelp(input: {
  actorUserId: string
  ownerUserId: string
  organizationId?: string | null
  requestId: string
  outcome: "done" | "declined"
  note?: string | null
}): Promise<
  | { ok: true; data: DesktopResponse }
  | {
      ok: false
      status: 400 | 402 | 403 | 404
      code: string
      message: string
    }
> {
  const ownerUserId = input.ownerUserId
  let row: DesktopRow | undefined
  if (input.actorUserId === ownerUserId) {
    const [existing] = await db
      .select()
      .from(desktop)
      .where(eq(desktop.userId, ownerUserId))
      .limit(1)
    row = existing
  } else {
    if (!input.organizationId) {
      return {
        ok: false,
        status: 400,
        code: "NO_ACTIVE_ORGANIZATION",
        message: "Select or create an organization first.",
      }
    }
    const view = await getTeamMemberDesktop(
      input.actorUserId,
      input.organizationId,
      ownerUserId
    )
    if (!view.ok) return view
    if (!view.data.canTakeover) {
      return {
        ok: false,
        status: 403,
        code: "FORBIDDEN",
        message: "You cannot resolve help on this desktop.",
      }
    }
    const [existing] = await db
      .select()
      .from(desktop)
      .where(eq(desktop.userId, ownerUserId))
      .limit(1)
    row = existing
  }

  if (!row) {
    return {
      ok: false,
      status: 404,
      code: "HELP_NOT_FOUND",
      message: "No desktop help request matches that id.",
    }
  }

  const requests = await listHelpRequests(row.id)
  const target = requests.find((item) => item.id === input.requestId)
  if (!target) {
    return {
      ok: false,
      status: 404,
      code: "HELP_NOT_FOUND",
      message: "No desktop help request matches that id.",
    }
  }

  if (
    !canSettleHelp({
      kind: target.kind,
      outcome: input.outcome,
      actorIsOwner: input.actorUserId === ownerUserId,
    })
  ) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Only the desktop owner can approve Vault use.",
    }
  }

  if (target.status === "pending") {
    const note =
      input.outcome === "declined" ? boundReason(input.note ?? "") : null
    const settled = await settleHelpRow({
      id: target.id,
      desktopId: row.id,
      status: input.outcome === "done" ? "resolved" : "declined",
      note,
    })
    if (settled) {
      const held = formatHeldDuration(Date.now() - target.createdAt.getTime())
      await recordAuditEvent({
        desktopId: row.id,
        userId: input.actorUserId,
        actor: "human",
        tool:
          input.outcome === "done"
            ? "human.help.resolved"
            : "human.help.declined",
        summary:
          input.outcome === "done"
            ? resolvedHelpAudit(target.kind, target.pageUrl, held)
            : declinedHelpAudit(target.kind, target.pageUrl, held, note),
      })
    }
  }

  if (row.takeoverActive && row.takeoverByUserId === input.actorUserId) {
    const [released] = await db
      .update(desktop)
      .set({ takeoverActive: false, takeoverByUserId: null })
      .where(eq(desktop.id, row.id))
      .returning()
    if (released) row = released
    await recordAuditEvent({
      desktopId: row.id,
      userId: input.actorUserId,
      actor: "human",
      tool: "human.release",
      summary: "human released control — agent ready",
    })
    await emitDesktopState(row)
  }

  if (input.actorUserId === ownerUserId) {
    return {
      ok: true,
      data: await buildOwnerDesktopResponse(
        row,
        input.actorUserId,
        input.organizationId
      ),
    }
  }
  const again = await getTeamMemberDesktop(
    input.actorUserId,
    input.organizationId ?? "",
    ownerUserId
  )
  if (!again.ok) return again
  return { ok: true, data: again.data }
}

export async function setDesktopSharing(
  userId: string,
  sharedWithOrg: boolean,
  activeOrganizationId?: string | null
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
        templateId: configuredDesktopTemplateId(),
        status: "stopped",
        sharedWithOrg,
      })
      .returning()
    row = inserted
  } else {
    const [updated] = await db
      .update(desktop)
      .set({ sharedWithOrg })
      .where(eq(desktop.id, row.id))
      .returning()
    if (updated) row = updated
  }

  await recordAuditEvent({
    desktopId: row.id,
    userId,
    actor: "human",
    tool: "desktop.share",
    summary: sharedWithOrg
      ? "shared desktop view with organization"
      : "made desktop private to owner and admins",
  })
  await emitDesktopState(row)

  return buildOwnerDesktopResponse(row, userId, activeOrganizationId)
}

export async function createDesktopSnapshot(
  userId: string,
  input: {
    name: string
    description?: string
    mode?: "full" | "filesystem"
  },
  actor: "human" | "agent" = "human",
  activeOrganizationId?: string | null
): Promise<
  | { ok: true; data: DesktopResponse; snapshot: SnapshotDto }
  | {
      ok: false
      status: 402 | 409 | 502 | 503
      code: string
      message: string
    }
> {
  const runtime = getDesktopRuntime()
  if (!runtime.isConfigured()) {
    return { ok: false, ...runtime.notConfigured }
  }

  const [row] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)

  if (!row || !row.sandboxId || row.status !== "running") {
    return {
      ok: false,
      status: 409,
      code: "DESKTOP_NOT_RUNNING",
      message: "Start your desktop before saving a checkpoint snapshot.",
    }
  }

  const entitlement = await resolveUserEntitlements(
    userId,
    activeOrganizationId
  )
  if (entitlement.usage.snapshotCount >= entitlement.limits.maxSnapshots) {
    return {
      ok: false,
      status: 402,
      code: "PLAN_LIMIT_REACHED",
      message: `Snapshot limit reached (${entitlement.usage.snapshotCount}/${entitlement.limits.maxSnapshots} on ${entitlement.planName}). ${SETTINGS_BILLING_ENABLED ? "Upgrade at /settings/billing or delete" : "Delete"} an older checkpoint.`,
    }
  }

  const cleanName = input.name.trim().slice(0, 80) || "checkpoint"
  const mode = "filesystem" as const

  try {
    const created = await runtime.snapshot(row.sandboxId, {
      name: `kompyutah-${row.id.slice(0, 8)}-${Date.now()}`,
      mode,
    })

    const [inserted] = await db
      .insert(desktopSnapshot)
      .values({
        id: randomUUID(),
        desktopId: row.id,
        userId,
        name: cleanName,
        description: input.description?.trim() || null,
        e2bSnapshotId: created.snapshotId,
        sourceSandboxId: row.sandboxId,
        mode,
        status: "ready",
      })
      .returning()

    const snapshot = toSnapshotDto(inserted)

    await recordAuditEvent({
      desktopId: row.id,
      userId,
      actor,
      tool: "desktop.snapshot.create",
      summary: `saved ${mode} checkpoint "${cleanName}" (${created.snapshotId})`,
    })

    const snapshots = await listSnapshotsForDesktop(row.id)
    await publishDesktopFact({
      type: "snapshots",
      desktopId: row.id,
      snapshots,
    })

    return {
      ok: true,
      data: await buildOwnerDesktopResponse(row, userId, activeOrganizationId),
      snapshot,
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create snapshot"
    const code =
      error instanceof DesktopRuntimeError
        ? error.code
        : "DESKTOP_SNAPSHOT_FAILED"

    await recordAuditEvent({
      desktopId: row.id,
      userId,
      actor,
      tool: "desktop.snapshot.create",
      summary: message,
      status: "error",
    })

    return {
      ok: false,
      status: runtimeFailureStatus(error),
      code,
      message,
    }
  }
}

export async function restoreDesktopSnapshot(
  userId: string,
  snapshotId: string,
  actor: "human" | "agent" = "human",
  activeOrganizationId?: string | null
): Promise<
  | { ok: true; data: DesktopResponse }
  | {
      ok: false
      status: 404 | 409 | 502 | 503
      code: string
      message: string
    }
> {
  const runtime = getDesktopRuntime()
  if (!runtime.isConfigured()) {
    return { ok: false, ...runtime.notConfigured }
  }

  const [snap] = await db
    .select()
    .from(desktopSnapshot)
    .where(
      and(
        eq(desktopSnapshot.id, snapshotId),
        eq(desktopSnapshot.userId, userId)
      )
    )
    .limit(1)

  if (!snap) {
    return {
      ok: false,
      status: 404,
      code: "SNAPSHOT_NOT_FOUND",
      message: "Checkpoint snapshot not found.",
    }
  }

  const [row] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.id, snap.desktopId))
    .limit(1)

  if (!row) {
    return {
      ok: false,
      status: 404,
      code: "DESKTOP_NOT_FOUND",
      message: "Desktop not found for snapshot.",
    }
  }

  if ((await releaseExpiredUpgrade(row)).status === UPGRADING) {
    return UPGRADE_IN_PROGRESS
  }

  const entitlement = await resolveUserEntitlements(
    userId,
    activeOrganizationId
  )

  try {
    let updatedRow: DesktopRow | undefined
    await replaceDesktopSandbox({
      previousSandboxId: row.sandboxId,
      restore: () =>
        runtime.restore({
          snapshotId: snap.e2bSnapshotId,
          userId,
          timeoutSeconds: entitlement.limits.sandboxTimeoutSeconds,
        }),
      commit: async (created) => {
        const vncPort = reportedVncPort(row.vncPort, created.vncPort)
        const vncUrl = vncUrlForPort(
          vncPort,
          row.vncUrl,
          (port) => runtime.vncUrl(created.sandboxId, created.domain, { port }),
          () => runtime.vncUrl(created.sandboxId, created.domain)
        )
        let versionFile: string | null = null
        try {
          versionFile = await runtime.readFile(
            created.sandboxId,
            "/etc/kompyutah/version",
            row.id
          )
        } catch {
          versionFile = null
        }
        const [updated] = await db
          .update(desktop)
          .set({
            sandboxId: created.sandboxId,
            status: "running",
            vncUrl,
            vncPort,
            lastActiveAt: new Date(),
            sessionEndsAt: desktopSessionEndsAt(
              new Date(),
              entitlement.limits.sandboxTimeoutSeconds
            ),
            imageVersion: imageVersionAfterRestore(versionFile),
          })
          .where(eq(desktop.id, row.id))
          .returning()
        updatedRow = updated
      },
      removePrevious: (sandboxId) => runtime.kill(sandboxId, row.id),
    })

    if (!updatedRow) {
      throw new DesktopRuntimeError(
        "Failed to restore snapshot",
        502,
        "DESKTOP_RESTORE_FAILED"
      )
    }

    await recordAuditEvent({
      desktopId: updatedRow.id,
      userId,
      actor,
      tool: "desktop.snapshot.restore",
      summary: `restored checkpoint "${snap.name}" -> ${updatedRow.sandboxId}`,
    })
    await emitDesktopState(updatedRow)

    return {
      ok: true,
      data: await buildOwnerDesktopResponse(
        updatedRow,
        userId,
        activeOrganizationId
      ),
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to restore snapshot"
    const code =
      error instanceof DesktopRuntimeError
        ? error.code
        : "DESKTOP_RESTORE_FAILED"

    await recordAuditEvent({
      desktopId: row.id,
      userId,
      actor,
      tool: "desktop.snapshot.restore",
      summary: message,
      status: "error",
    })

    return {
      ok: false,
      status: runtimeFailureStatus(error),
      code,
      message,
    }
  }
}

export async function deleteDesktopSnapshot(
  userId: string,
  snapshotId: string
): Promise<
  | { ok: true; deletedId: string; snapshots: SnapshotDto[] }
  | { ok: false; status: 404 | 502 | 503; code: string; message: string }
> {
  const [snap] = await db
    .select()
    .from(desktopSnapshot)
    .where(
      and(
        eq(desktopSnapshot.id, snapshotId),
        eq(desktopSnapshot.userId, userId)
      )
    )
    .limit(1)

  if (!snap) {
    return {
      ok: false,
      status: 404,
      code: "SNAPSHOT_NOT_FOUND",
      message: "Checkpoint snapshot not found.",
    }
  }

  const runtime = getDesktopRuntime()
  let removed: boolean | undefined
  let thrown = false
  if (runtime.isConfigured()) {
    try {
      removed = await runtime.deleteSnapshot(snap.e2bSnapshotId)
    } catch (error) {
      thrown = true
      const message =
        error instanceof Error ? error.message : "Failed to delete checkpoint"
      const code =
        error instanceof DesktopRuntimeError
          ? error.code
          : "DESKTOP_SNAPSHOT_DELETE_FAILED"
      if (snapshotRowAfterDelete({ configured: true, thrown }) === "keep-row") {
        return {
          ok: false,
          status: runtimeFailureStatus(error),
          code,
          message,
        }
      }
    }
  }

  if (
    snapshotRowAfterDelete({
      configured: runtime.isConfigured(),
      removed,
      thrown,
    }) === "keep-row"
  ) {
    return {
      ok: false,
      status: 502,
      code: "DESKTOP_SNAPSHOT_DELETE_FAILED",
      message: "Checkpoint could not be deleted. Try again.",
    }
  }

  await db.delete(desktopSnapshot).where(eq(desktopSnapshot.id, snap.id))

  await recordAuditEvent({
    desktopId: snap.desktopId,
    userId,
    actor: "human",
    tool: "desktop.snapshot.delete",
    summary: `deleted checkpoint "${snap.name}"`,
  })

  const snapshots = await listSnapshotsForDesktop(snap.desktopId)
  await publishDesktopFact({
    type: "snapshots",
    desktopId: snap.desktopId,
    snapshots,
  })

  return {
    ok: true,
    deletedId: snap.id,
    snapshots,
  }
}

export async function listTeamDesktops(
  viewerUserId: string,
  organizationId: string
): Promise<
  | { ok: true; data: TeamDesktopsResponse }
  | { ok: false; status: 403 | 404; code: string; message: string }
> {
  const [[org], [viewerMembership]] = await Promise.all([
    db
      .select({
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
      })
      .from(organization)
      .where(eq(organization.id, organizationId))
      .limit(1),
    db
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, viewerUserId)
        )
      )
      .limit(1),
  ])

  if (!org) {
    return {
      ok: false,
      status: 404,
      code: "ORGANIZATION_NOT_FOUND",
      message: "Organization not found.",
    }
  }

  if (!viewerMembership) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "You are not a member of this organization.",
    }
  }

  const viewerRole = parseRole(viewerMembership.role)

  const rows = await db
    .select({
      userId: member.userId,
      role: member.role,
      name: user.name,
      email: user.email,
      image: user.image,
      desktopId: desktop.id,
      status: desktop.status,
      takeoverActive: desktop.takeoverActive,
      takeoverByUserId: desktop.takeoverByUserId,
      sharedWithOrg: desktop.sharedWithOrg,
      lastActiveAt: desktop.lastActiveAt,
    })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .leftJoin(desktop, eq(desktop.userId, member.userId))
    .where(eq(member.organizationId, organizationId))
    .orderBy(asc(member.createdAt))

  const takeoverUserIds = [
    ...new Set(
      rows
        .map((r) => r.takeoverByUserId)
        .filter((id): id is string => Boolean(id))
    ),
  ]

  const [orgEntitlement, takeoverUsers] = await Promise.all([
    resolveOrgEntitlement(organizationId, { memberCount: rows.length }),
    takeoverUserIds.length > 0
      ? db
          .select({ id: user.id, name: user.name, email: user.email })
          .from(user)
          .where(inArray(user.id, takeoverUserIds))
      : Promise.resolve([]),
  ])

  const takeoverNameMap = new Map(
    takeoverUsers.map((u) => [u.id, u.name || u.email])
  )

  const members: TeamMemberDesktopDto[] = rows.map((row) => {
    const sharedWithOrg = row.sharedWithOrg ?? true
    const canView = decideTeammateDesktopAccess({
      viewerUserId,
      ownerUserId: row.userId,
      sharedWithOrg,
    }).ok

    return {
      userId: row.userId,
      name: row.name,
      email: row.email,
      image: row.image,
      role: row.role,
      desktopId: row.desktopId,
      status: normalizeStatus(row.status ?? "stopped"),
      takeoverActive: row.takeoverActive ?? false,
      takeoverByUserId: row.takeoverByUserId ?? null,
      takeoverByName: row.takeoverByUserId
        ? (takeoverNameMap.get(row.takeoverByUserId) ?? null)
        : null,
      sharedWithOrg,
      canView,
      lastActiveAt: row.lastActiveAt ? row.lastActiveAt.toISOString() : null,
    }
  })

  return {
    ok: true,
    data: {
      organization: org,
      viewerRole,
      orgEntitlement,
      members,
    },
  }
}

export async function getTeamMemberDesktop(
  viewerUserId: string,
  organizationId: string,
  targetUserId: string
): Promise<
  | { ok: true; data: DesktopResponse }
  | { ok: false; status: 403 | 404; code: string; message: string }
> {
  if (viewerUserId === targetUserId) {
    return {
      ok: true,
      data: await getDesktopForUser(viewerUserId, organizationId),
    }
  }

  const [viewerMembership, targetMembership] = await Promise.all([
    db
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, viewerUserId)
        )
      )
      .limit(1),
    db
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, targetUserId)
        )
      )
      .limit(1),
  ])

  if (!viewerMembership[0]) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "You are not a member of this organization.",
    }
  }

  if (!targetMembership[0]) {
    return {
      ok: false,
      status: 404,
      code: "MEMBER_NOT_FOUND",
      message: "Team member not found in this organization.",
    }
  }

  const viewerRole = parseRole(viewerMembership[0].role)
  const viewerIsAdmin = viewerRole === "owner" || viewerRole === "admin"

  const [existing] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, targetUserId))
    .limit(1)

  if (
    existing &&
    !decideTeammateDesktopAccess({
      viewerUserId,
      ownerUserId: targetUserId,
      sharedWithOrg: existing.sharedWithOrg,
    }).ok
  ) {
    return {
      ok: false,
      status: 403,
      code: "DESKTOP_PRIVATE",
      message: "This teammate has disabled organization viewing.",
    }
  }

  const [orgEntitlement, entitlement, owner] = await Promise.all([
    resolveOrgEntitlement(organizationId),
    resolveUserEntitlements(targetUserId, organizationId),
    getDesktopOwner(targetUserId),
  ])

  const canTakeover = viewerIsAdmin && orgEntitlement.sharedTakeoverEnabled

  if (!existing) {
    return {
      ok: true,
      data: {
        desktop: null,
        auditLogs: [],
        snapshots: [],
        entitlement,
        runtimeConfigured: getDesktopRuntime().isConfigured(),
        mcpUrl: "",
        owner,
        viewerRole,
        readOnly: true,
        canTakeover,
        pendingHelp: [],
        imageUpdate: imageUpdateFor(null),
      },
    }
  }

  const current = await syncSandboxStatus(existing)
  const isViewerHolding = Boolean(
    current.takeoverActive && current.takeoverByUserId === viewerUserId
  )
  const readOnly = !isViewerHolding

  const [takeoverByName, auditLogs, snapshots, pendingHelp] = await Promise.all(
    [
      resolveTakeoverByName(current.takeoverByUserId),
      listRecentAuditLogs(current.id, entitlement.limits.auditRetentionDays),
      listSnapshotsForDesktop(current.id),
      pendingHelpFor(current.id, { includeApproval: false }),
    ]
  )

  return {
    ok: true,
    data: {
      desktop: toDto(current, takeoverByName, { viewOnly: readOnly }),
      auditLogs,
      snapshots,
      entitlement,
      runtimeConfigured: getDesktopRuntime().isConfigured(),
      mcpUrl: "",
      owner,
      viewerRole,
      readOnly,
      canTakeover,
      pendingHelp,
      imageUpdate: imageUpdateFor(current),
    },
  }
}

export async function setTeamMemberTakeover(
  viewerUserId: string,
  organizationId: string,
  targetUserId: string,
  active: boolean
): Promise<
  | { ok: true; data: DesktopResponse }
  | { ok: false; status: 402 | 403 | 404; code: string; message: string }
> {
  if (viewerUserId === targetUserId) {
    return {
      ok: true,
      data: await setTakeoverState(viewerUserId, active, organizationId),
    }
  }

  const [viewerMembership, targetMembership, orgEntitlement, viewerInfo] =
    await Promise.all([
      db
        .select({ role: member.role })
        .from(member)
        .where(
          and(
            eq(member.organizationId, organizationId),
            eq(member.userId, viewerUserId)
          )
        )
        .limit(1),
      db
        .select({ role: member.role })
        .from(member)
        .where(
          and(
            eq(member.organizationId, organizationId),
            eq(member.userId, targetUserId)
          )
        )
        .limit(1),
      resolveOrgEntitlement(organizationId),
      getDesktopOwner(viewerUserId),
    ])

  if (!viewerMembership[0]) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "You are not a member of this organization.",
    }
  }

  const viewerRole = parseRole(viewerMembership[0].role)
  if (viewerRole !== "owner" && viewerRole !== "admin") {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message:
        "Only organization owners or admins can take over team desktops.",
    }
  }

  if (!targetMembership[0]) {
    return {
      ok: false,
      status: 404,
      code: "MEMBER_NOT_FOUND",
      message: "Team member not found in this organization.",
    }
  }

  if (!orgEntitlement.sharedTakeoverEnabled) {
    return {
      ok: false,
      status: 402,
      code: "TEAM_PLAN_REQUIRED",
      message:
        "Shared team VNC takeover handoff requires the Team plan ($39/seat/mo). Upgrade at /organization/billing.",
    }
  }

  let [row] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, targetUserId))
    .limit(1)

  if (
    row &&
    !decideTeammateDesktopAccess({
      viewerUserId,
      ownerUserId: targetUserId,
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

  if (!row) {
    const [inserted] = await db
      .insert(desktop)
      .values({
        id: randomUUID(),
        userId: targetUserId,
        templateId: configuredDesktopTemplateId(),
        status: "stopped",
        takeoverActive: active,
        takeoverByUserId: active ? viewerUserId : null,
      })
      .returning()
    row = inserted
  } else {
    const [updated] = await db
      .update(desktop)
      .set({
        takeoverActive: active,
        takeoverByUserId: active ? viewerUserId : null,
      })
      .where(eq(desktop.id, row.id))
      .returning()
    if (updated) row = updated
  }

  const actorLabel = viewerInfo.name || viewerInfo.email || "admin"
  await recordAuditEvent({
    desktopId: row.id,
    userId: targetUserId,
    actor: "human",
    tool: active ? "human.takeover" : "human.release",
    summary: active
      ? `${actorLabel} took control — agent mutations paused`
      : `${actorLabel} released control — agent ready`,
  })
  await emitDesktopState(row)

  return getTeamMemberDesktop(viewerUserId, organizationId, targetUserId)
}
