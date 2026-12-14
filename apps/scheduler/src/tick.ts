import { randomUUID } from "node:crypto"

import { desktopIsIdle, type DesktopCommand } from "@kompyutah/domain"
import { db, type LockClient } from "@kompyutah/db"
import { and, eq } from "drizzle-orm"

import { desktop } from "../../web/server/db/app-schema"

const LOCK_KEY1 = 14012
const LOCK_KEY2 = 6
const LOCAL_HOST_ID = "local"

export type TickResult = {
  locked: boolean
  paused: number
}

function placedOnLocalHost(hostId: string | null): boolean {
  return hostId === null || hostId === LOCAL_HOST_ID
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
  if (lock.rows[0]?.locked !== true) return { locked: false, paused: 0 }
  if (input.idleMs <= 0) return { locked: true, paused: 0 }

  const rows = await db
    .select({
      id: desktop.id,
      lastActiveAt: desktop.lastActiveAt,
      hostId: desktop.hostId,
    })
    .from(desktop)
    .where(eq(desktop.status, "running"))

  let paused = 0
  for (const row of rows) {
    if (!placedOnLocalHost(row.hostId)) continue
    if (!desktopIsIdle(row.lastActiveAt, input.now, input.idleMs)) continue
    const claimed = await db
      .update(desktop)
      .set({ status: "paused", vncUrl: null })
      .where(and(eq(desktop.id, row.id), eq(desktop.status, "running")))
      .returning({ id: desktop.id })
    if (claimed.length !== 1) continue
    await input.publish({
      commandId: randomUUID(),
      desktopId: row.id,
      action: "ensure-paused",
    })
    paused += 1
  }
  return { locked: true, paused }
}
