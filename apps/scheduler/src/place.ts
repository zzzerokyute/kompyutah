import { randomUUID } from "node:crypto"

import { parseHostCapacity } from "@kompyutah/contracts"
import { db } from "@kompyutah/db"
import { host as hostTable } from "@kompyutah/db/schema"
import {
  admitRunningDesktop,
  type DesktopCommand,
  type HostCapacity,
} from "@kompyutah/domain"
import { eq } from "drizzle-orm"
import { StringCodec, type NatsConnection } from "nats"

import { desktop } from "@kompyutah/db/schema"

export const HOST_CAPACITY_HEARTBEAT_MS = 3_000

const sc = StringCodec()

export type PlacedStart =
  | { ok: true; desktopId: string; hostId: string | null }
  | { ok: false; message: string }

export function capacityIsFresh(
  fact: HostCapacity,
  now: Date,
  heartbeatMs: number
): boolean {
  if (!Number.isFinite(heartbeatMs) || heartbeatMs < 0) return false
  const seen = Date.parse(fact.seenAt)
  if (!Number.isFinite(seen)) return false
  return now.getTime() - seen <= heartbeatMs
}

export function rememberHostCapacity(
  book: Map<string, HostCapacity>,
  fact: HostCapacity
): void {
  const nextSeen = Date.parse(fact.seenAt)
  if (!Number.isFinite(nextSeen)) return
  const current = book.get(fact.hostId)
  if (current) {
    const currentSeen = Date.parse(current.seenAt)
    if (Number.isFinite(currentSeen) && nextSeen < currentSeen) return
  }
  book.set(fact.hostId, fact)
}

export function freshHostIds(
  facts: Iterable<HostCapacity>,
  now: Date,
  heartbeatMs: number
): string[] {
  return [...facts]
    .filter((fact) => capacityIsFresh(fact, now, heartbeatMs))
    .map((fact) => fact.hostId)
    .sort(compareHostId)
}

function compareHostId(left: string, right: string): number {
  if (left < right) return -1
  if (left > right) return 1
  return 0
}

export function pickHost(input: {
  facts: Iterable<HostCapacity>
  now: Date
  heartbeatMs: number
}): HostCapacity | null {
  const book = new Map<string, HostCapacity>()
  for (const fact of input.facts) rememberHostCapacity(book, fact)
  const fresh = [...book.values()]
    .filter((fact) => capacityIsFresh(fact, input.now, input.heartbeatMs))
    .sort((left, right) => compareHostId(left.hostId, right.hostId))
  for (const fact of fresh) {
    const admission = admitRunningDesktop({
      alreadyRunning: false,
      otherLive: fact.running,
      cap: fact.maxRunning,
      memAvailableMib: fact.memAvailableMib,
      vmMemoryMib: fact.vmMemoryMib,
      headroomMib: 0,
    })
    if (admission.ok) return fact
  }
  return null
}

export function watchHostCapacity(
  nc: NatsConnection,
  book: Map<string, HostCapacity>
): void {
  const subscription = nc.subscribe("fact.host.*.capacity")
  void (async () => {
    try {
      for await (const message of subscription) {
        try {
          const fact = parseHostCapacity(JSON.parse(sc.decode(message.data)))
          rememberHostCapacity(book, fact)
          await db
            .insert(hostTable)
            .values({
              id: fact.hostId,
              agentUrl: "http://127.0.0.1",
              vncHost: fact.vncHost,
              maxRunning: fact.maxRunning,
            })
            .onConflictDoUpdate({
              target: hostTable.id,
              set: {
                vncHost: fact.vncHost,
                maxRunning: fact.maxRunning,
                lastSeenAt: new Date(),
              },
            })
        } catch (error) {
          const detail =
            error instanceof Error ? error.message : "invalid capacity"
          console.error(JSON.stringify({ capacity: false, detail }))
        }
      }
    } catch {
      return
    }
  })()
}

async function publishRunning(
  publish: (hostId: string, command: DesktopCommand) => Promise<void>,
  hostId: string,
  desktopId: string
): Promise<void> {
  await publish(hostId, {
    commandId: randomUUID(),
    desktopId,
    action: "ensure-running",
  })
}

export async function startPlacedDesktop(input: {
  userId: string
  facts: Iterable<HostCapacity>
  now: Date
  heartbeatMs: number
  publish: (hostId: string, command: DesktopCommand) => Promise<void>
}): Promise<PlacedStart> {
  const [existing] = await db
    .select({ id: desktop.id, hostId: desktop.hostId })
    .from(desktop)
    .where(eq(desktop.userId, input.userId))
    .limit(1)
  if (existing) {
    if (existing.hostId) {
      await publishRunning(input.publish, existing.hostId, existing.id)
    }
    return { ok: true, desktopId: existing.id, hostId: existing.hostId }
  }

  const chosen = pickHost({
    facts: input.facts,
    now: input.now,
    heartbeatMs: input.heartbeatMs,
  })
  if (!chosen) return { ok: false, message: "No host has a free slot." }

  const desktopId = randomUUID()
  const [inserted] = await db
    .insert(desktop)
    .values({
      id: desktopId,
      userId: input.userId,
      hostId: chosen.hostId,
      status: "running",
    })
    .onConflictDoNothing({ target: desktop.userId })
    .returning({ id: desktop.id, hostId: desktop.hostId })

  if (!inserted) {
    const [winner] = await db
      .select({ id: desktop.id, hostId: desktop.hostId })
      .from(desktop)
      .where(eq(desktop.userId, input.userId))
      .limit(1)
    if (!winner) throw new Error("desktop insert lost the row")
    if (winner.hostId) {
      await publishRunning(input.publish, winner.hostId, winner.id)
    }
    return { ok: true, desktopId: winner.id, hostId: winner.hostId }
  }

  await publishRunning(input.publish, chosen.hostId, inserted.id)
  return { ok: true, desktopId: inserted.id, hostId: inserted.hostId }
}
