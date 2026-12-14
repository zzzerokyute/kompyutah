import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import test from "node:test"

import type { DesktopCommand, HostCapacity } from "@kompyutah/domain"

process.env.DATABASE_URL ??=
  "postgres://kompyutah:kompyutah@localhost:5432/kompyutah"

const NOW = new Date("2026-01-01T00:00:03.000Z")
const HEARTBEAT_MS = 3_000
const FRESH = "2026-01-01T00:00:00.000Z"
const STALE = "2025-12-31T23:59:59.999Z"

function fact(
  hostId: string,
  running: number,
  seenAt: string,
  maxRunning = 7
): HostCapacity {
  return {
    hostId,
    maxRunning,
    running,
    memAvailableMib: null,
    vmMemoryMib: 1536,
    vncHost: "127.0.0.1",
    seenAt,
  }
}

test("placement picks the host with a free slot", async () => {
  const { pickHost } = await import("./place")
  const full = fact("host-a", 7, FRESH)
  const open = fact("host-b", 1, FRESH)
  const chosen = pickHost({
    facts: [full, open],
    now: NOW,
    heartbeatMs: HEARTBEAT_MS,
  })
  assert.equal(chosen?.hostId, "host-b")

  const earlier = pickHost({
    facts: [fact("host-a", 6, FRESH), fact("host-b", 0, FRESH)],
    now: NOW,
    heartbeatMs: HEARTBEAT_MS,
  })
  assert.equal(earlier?.hostId, "host-a")

  const none = pickHost({
    facts: [fact("host-a", 7, FRESH), fact("host-b", 7, FRESH)],
    now: NOW,
    heartbeatMs: HEARTBEAT_MS,
  })
  assert.equal(none, null)
})

test("a stale capacity fact is not a candidate", async () => {
  const { pickHost } = await import("./place")
  const onlyStaleHasRoom = pickHost({
    facts: [fact("host-a", 0, STALE), fact("host-b", 7, FRESH)],
    now: NOW,
    heartbeatMs: HEARTBEAT_MS,
  })
  assert.equal(onlyStaleHasRoom, null)

  const freshOther = pickHost({
    facts: [fact("host-a", 0, STALE), fact("host-b", 2, FRESH)],
    now: NOW,
    heartbeatMs: HEARTBEAT_MS,
  })
  assert.equal(freshOther?.hostId, "host-b")

  const boundary = pickHost({
    facts: [fact("host-a", 0, FRESH)],
    now: NOW,
    heartbeatMs: HEARTBEAT_MS,
  })
  assert.equal(boundary?.hostId, "host-a")

  const invalid = pickHost({
    facts: [fact("host-a", 0, "not-a-time")],
    now: NOW,
    heartbeatMs: HEARTBEAT_MS,
  })
  assert.equal(invalid, null)
})

test("two starts for one user still yield one desktop", async () => {
  const { createLockClient } = await import("@kompyutah/db")
  const { startPlacedDesktop } = await import("./place")
  const suffix = randomUUID()
  const hostA = `host-a-${suffix}`
  const hostB = `host-b-${suffix}`
  const userId = randomUUID()
  const admin = createLockClient()
  await admin.connect()
  const published: { hostId: string; command: DesktopCommand }[] = []
  const publish = async (hostId: string, command: DesktopCommand) => {
    published.push({ hostId, command })
  }
  const facts = [
    fact(hostA, 0, new Date().toISOString()),
    fact(hostB, 0, new Date().toISOString()),
  ]
  try {
    const constraint = await admin.query<{ conname: string }>(
      `SELECT conname FROM pg_constraint WHERE conname = 'desktop_user_id_unique'`
    )
    assert.equal(constraint.rows[0]?.conname, "desktop_user_id_unique")
    await admin.query(
      `INSERT INTO host (id, agent_url, vnc_host, max_running)
       VALUES ($1, 'http://127.0.0.1', '127.0.0.1', 7),
              ($2, 'http://127.0.0.1', '127.0.0.1', 7)`,
      [hostA, hostB]
    )
    await admin.query(
      `INSERT INTO "user" (id, name, email, email_verified)
       VALUES ($1, 'placement', $2, false)`,
      [userId, `${userId}@placement.test`]
    )

    const [first, second] = await Promise.all([
      startPlacedDesktop({
        userId,
        facts,
        now: new Date(),
        heartbeatMs: 60_000,
        publish,
      }),
      startPlacedDesktop({
        userId,
        facts,
        now: new Date(),
        heartbeatMs: 60_000,
        publish,
      }),
    ])
    assert.equal(first.ok, true)
    assert.equal(second.ok, true)
    if (!first.ok || !second.ok) return
    assert.equal(first.desktopId, second.desktopId)
    assert.equal(first.hostId, hostA)
    assert.equal(second.hostId, hostA)

    const moved = await startPlacedDesktop({
      userId,
      facts: [
        fact(hostA, 7, new Date().toISOString()),
        fact(hostB, 0, new Date().toISOString()),
      ],
      now: new Date(),
      heartbeatMs: HEARTBEAT_MS,
      publish,
    })
    assert.equal(moved.ok, true)
    if (!moved.ok) return
    assert.equal(moved.desktopId, first.desktopId)
    assert.equal(moved.hostId, hostA)

    const rows = await admin.query<{ n: number; host_id: string }>(
      `SELECT count(*)::int AS n, host_id FROM desktop WHERE user_id = $1 GROUP BY host_id`,
      [userId]
    )
    assert.equal(rows.rows.length, 1)
    assert.equal(rows.rows[0]?.n, 1)
    assert.equal(rows.rows[0]?.host_id, hostA)
    assert.ok(published.length >= 1)
    for (const item of published) {
      assert.equal(item.hostId, hostA)
      assert.equal(item.command.desktopId, first.desktopId)
      assert.equal(item.command.action, "ensure-running")
    }
  } finally {
    await admin.query(`DELETE FROM "user" WHERE id = $1`, [userId])
    await admin.query(`DELETE FROM host WHERE id = ANY($1::text[])`, [
      [hostA, hostB],
    ])
    await admin.end()
  }
})

test.after(async () => {
  const { pool } = await import("@kompyutah/db")
  await pool.end()
})
