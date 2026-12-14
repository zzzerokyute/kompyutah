import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { Client } from "pg"

const databaseUrl =
  process.env.DATABASE_URL ??
  "postgres://kompyutah:kompyutah@localhost:5432/kompyutah"

function backfillSql(): { insertHost: string; assignLocal: string } {
  const migration = join(
    dirname(fileURLToPath(import.meta.url)),
    "migrations/0007_silly_luckman.sql"
  )
  const statements = readFileSync(migration, "utf8")
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0)
  const insertHost = statements.find((statement) =>
    statement.startsWith("INSERT INTO")
  )
  const assignLocal = statements.find((statement) =>
    statement.startsWith("UPDATE")
  )
  if (!insertHost || !assignLocal) {
    throw new Error("0007_silly_luckman.sql is missing the host backfill")
  }
  return { insertHost, assignLocal }
}

test("the host backfill assigns local once, and one stopped start claim wins", async () => {
  const { insertHost, assignLocal } = backfillSql()
  const userId = randomUUID()
  const desktopId = randomUUID()
  const email = `${userId}@host-placement.test`
  const admin = new Client({ connectionString: databaseUrl })
  await admin.connect()
  const left = new Client({ connectionString: databaseUrl })
  const right = new Client({ connectionString: databaseUrl })
  try {
    await admin.query(
      `INSERT INTO "user" (id, name, email, email_verified)
       VALUES ($1, 'host placement', $2, false)`,
      [userId, email]
    )
    await admin.query(
      `INSERT INTO desktop (id, user_id, status)
       VALUES ($1, $2, 'stopped')`,
      [desktopId, userId]
    )

    await admin.query(assignLocal)
    const assigned = await admin.query<{ host_id: string }>(
      `SELECT host_id FROM desktop WHERE id = $1`,
      [desktopId]
    )
    assert.equal(assigned.rows[0]?.host_id, "local")

    const before = await admin.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM host`
    )
    await admin.query(insertHost)
    await admin.query(insertHost)
    const localHosts = await admin.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM host WHERE id = 'local'`
    )
    const after = await admin.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM host`
    )
    assert.equal(localHosts.rows[0]?.n, 1)
    assert.equal(after.rows[0]?.n, before.rows[0]?.n)

    const host = await admin.query<{
      agent_url: string
      vnc_host: string
      max_running: number
    }>(`SELECT agent_url, vnc_host, max_running FROM host WHERE id = 'local'`)
    assert.equal(host.rows[0]?.agent_url, "http://127.0.0.1")
    assert.equal(host.rows[0]?.vnc_host, "127.0.0.1")
    assert.equal(host.rows[0]?.max_running, 7)

    await left.connect()
    await right.connect()
    const claim = `UPDATE desktop SET status = 'starting' WHERE id = $1 AND status = 'stopped'`
    const [first, second] = await Promise.all([
      left.query(claim, [desktopId]),
      right.query(claim, [desktopId]),
    ])
    const updated = [first.rowCount ?? 0, second.rowCount ?? 0].sort()
    assert.deepEqual(updated, [0, 1])
  } finally {
    await left.end()
    await right.end()
    await admin.query(`DELETE FROM desktop WHERE id = $1`, [desktopId])
    await admin.query(`DELETE FROM "user" WHERE id = $1`, [userId])
    const leftover = await admin.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM "user" WHERE id = $1`,
      [userId]
    )
    await admin.end()
    assert.equal(leftover.rows[0]?.n, 0)
  }
})
