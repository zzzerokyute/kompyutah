import {
  desktopIsIdle,
  desktopSessionExpired,
  type DesktopCommand,
} from "@kompyutah/domain"
import { db, type LockClient } from "@kompyutah/db"
import { and, eq } from "drizzle-orm"
import { randomUUID } from "node:crypto"

import { desktop, desktopAuditLog } from "@kompyutah/db/schema"

import { pauseIdleDesktop } from "./idle-pause"

const LOCK_KEY1 = 14012
const LOCK_KEY2 = 6
const LOCAL_HOST_ID = "local"

export type TickResult = {
  locked: boolean
  paused: number
  sessionLimited: number
}

function placedOnLocalHost(hostId: string | null): boolean {
  return hostId === null || hostId === LOCAL_HOST_ID
}

type PauseReason = "session-limit" | "idle"

function pauseReason(
  row: { lastActiveAt: Date | null; sessionEndsAt: Date | null },
  now: Date,
  idleMs: number
): PauseReason | null {
  if (desktopSessionExpired(row.sessionEndsAt, now)) return "session-limit"
  if (desktopIsIdle(row.lastActiveAt, now, idleMs)) return "idle"
  return null
}

export async function tickScheduler(input: {
  lockClient: LockClient
  idleMs: number
  now: Date
  publish: (command: DesktopCommand) => Promise<void>
}): Promise<TickResult> {
  const lock = await input.lockClient.query<{ locked: boolean }>(
    "SELECT pg_try_advisory_lock($1::integer, $2::integer) AS locked",
    [LOCK_KEY1, LOCK_KEY2]
  )
  if (lock.rows[0]?.locked !== true) {
    return { locked: false, paused: 0, sessionLimited: 0 }
  }

  const rows = await db
    .select({
      id: desktop.id,
      userId: desktop.userId,
      sandboxId: desktop.sandboxId,
      lastActiveAt: desktop.lastActiveAt,
      sessionEndsAt: desktop.sessionEndsAt,
      hostId: desktop.hostId,
    })
    .from(desktop)
    .where(eq(desktop.status, "running"))

  let paused = 0
  let sessionLimited = 0
  for (const row of rows) {
    if (!placedOnLocalHost(row.hostId)) continue
    const reason = pauseReason(row, input.now, input.idleMs)
    if (reason === null) continue
    const outcome = await pauseIdleDesktop({
      desktopId: row.id,
      sandboxId: row.sandboxId,
      publish: input.publish,
    })
    if (outcome !== "paused") continue
    const claimed = await db
      .update(desktop)
      .set({ status: "paused", vncUrl: null, sessionEndsAt: null })
      .where(and(eq(desktop.id, row.id), eq(desktop.status, "running")))
      .returning({ id: desktop.id })
    if (claimed.length !== 1) continue
    paused += 1
    if (reason !== "session-limit") continue
    sessionLimited += 1
    console.log(
      JSON.stringify({
        code: "DESKTOP_SESSION_LIMIT",
        desktopId: row.id,
        sandboxId: row.sandboxId,
        sessionEndsAt: row.sessionEndsAt?.toISOString() ?? null,
        pausedAt: new Date().toISOString(),
      })
    )
    await db.insert(desktopAuditLog).values({
      id: randomUUID(),
      desktopId: row.id,
      userId: row.userId,
      actor: "system",
      tool: "desktop.session-limit",
      summary:
        "paused: the plan's desktop session limit ran out. Files stay on disk; resume starts a new session.",
    })
  }
  return { locked: true, paused, sessionLimited }
}
