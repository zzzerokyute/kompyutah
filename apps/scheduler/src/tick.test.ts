import assert from "node:assert/strict"
import { spawn, type ChildProcess } from "node:child_process"
import { randomUUID } from "node:crypto"
import test from "node:test"

import type { DesktopCommand } from "@kompyutah/domain"

process.env.DATABASE_URL ??=
  "postgres://kompyutah:kompyutah@localhost:5432/kompyutah"
process.env.NATS_URL ??= "nats://127.0.0.1:4222"

const databaseUrl = process.env.DATABASE_URL

function pausesFor(
  published: { loop: "a" | "b"; command: DesktopCommand }[],
  desktopId: string
) {
  return published.filter(
    (item) =>
      item.command.action === "ensure-paused" &&
      item.command.desktopId === desktopId
  )
}

test("two loops publish one pause, then the other loop takes the next tick", async () => {
  const { createLockClient } = await import("@kompyutah/db")
  const { tickScheduler } = await import("./tick")
  const userId = randomUUID()
  const desktopId = randomUUID()
  const admin = createLockClient()
  const loopA = createLockClient()
  const loopB = createLockClient()
  await admin.connect()
  await loopA.connect()
  await loopB.connect()
  const published: { loop: "a" | "b"; command: DesktopCommand }[] = []
  const closed = new Set<string>()

  async function close(name: string, client: { end(): Promise<void> }) {
    if (closed.has(name)) return
    closed.add(name)
    await client.end()
  }

  const publish =
    (loop: "a" | "b") =>
    async (command: DesktopCommand): Promise<void> => {
      published.push({ loop, command })
    }

  const now = new Date("2000-01-01T00:00:00Z")
  try {
    await admin.query(
      `INSERT INTO "user" (id, name, email, email_verified)
       VALUES ($1, 'scheduler', $2, false)`,
      [userId, `${userId}@scheduler.test`]
    )
    await admin.query(
      `INSERT INTO desktop (id, user_id, status, host_id, sandbox_id, last_active_at, vnc_url)
       VALUES ($1, $2, 'running', 'local', $1, $3, 'http://vnc.local')`,
      [desktopId, userId, new Date("1999-01-01T00:00:00Z")]
    )

    await Promise.all([
      tickScheduler({
        lockClient: loopA,
        idleMs: 60_000,
        now,
        publish: publish("a"),
      }),
      tickScheduler({
        lockClient: loopB,
        idleMs: 60_000,
        now,
        publish: publish("b"),
      }),
    ])

    const first = pausesFor(published, desktopId)
    assert.equal(first.length, 1)
    const holder = first[0]?.loop
    assert.ok(holder === "a" || holder === "b")
    const row = await admin.query<{
      status: string
      vnc_url: string | null
      host_id: string
    }>(`SELECT status, vnc_url, host_id FROM desktop WHERE id = $1`, [
      desktopId,
    ])
    assert.equal(row.rows[0]?.status, "paused")
    assert.equal(row.rows[0]?.vnc_url, null)
    assert.equal(row.rows[0]?.host_id, "local")

    const survivor = holder === "a" ? "b" : "a"
    const survivorClient = holder === "a" ? loopB : loopA
    await close(holder, holder === "a" ? loopA : loopB)

    await tickScheduler({
      lockClient: survivorClient,
      idleMs: 60_000,
      now,
      publish: publish(survivor),
    })
    assert.equal(pausesFor(published, desktopId).length, 1)

    await admin.query(
      `UPDATE desktop SET status = 'running', vnc_url = 'http://vnc.local' WHERE id = $1`,
      [desktopId]
    )
    await tickScheduler({
      lockClient: survivorClient,
      idleMs: 60_000,
      now,
      publish: publish(survivor),
    })
    const afterHandoff = pausesFor(published, desktopId)
    assert.equal(afterHandoff.length, 2)
    assert.equal(afterHandoff[1]?.loop, survivor)
    assert.notEqual(afterHandoff[0]?.loop, afterHandoff[1]?.loop)
  } finally {
    await admin.query(`DELETE FROM desktop WHERE id = $1`, [desktopId])
    await admin.query(`DELETE FROM "user" WHERE id = $1`, [userId])
    await close("admin", admin)
    await close("a", loopA)
    await close("b", loopB)
  }
})

test("an active desktop past its session limit is paused, one inside it keeps running", async () => {
  const { createLockClient } = await import("@kompyutah/db")
  const { tickScheduler } = await import("./tick")
  const admin = createLockClient()
  const loop = createLockClient()
  await admin.connect()
  await loop.connect()
  // Year 2000, so a live row in a shared database is never past this deadline.
  const now = new Date("2000-01-01T00:02:00Z")
  const expiredUser = randomUUID()
  const expired = randomUUID()
  const insideUser = randomUUID()
  const inside = randomUUID()
  const published: DesktopCommand[] = []
  try {
    for (const [userId, desktopId, endsAt] of [
      [expiredUser, expired, new Date("2000-01-01T00:01:59Z")],
      [insideUser, inside, new Date("2000-01-01T00:30:00Z")],
    ] as const) {
      await admin.query(
        `INSERT INTO "user" (id, name, email, email_verified)
         VALUES ($1, 'session limit', $2, false)`,
        [userId, `${userId}@session-limit.test`]
      )
      await admin.query(
        `INSERT INTO desktop (id, user_id, status, host_id, sandbox_id, last_active_at, session_ends_at, vnc_url)
         VALUES ($1, $2, 'running', 'local', $1, $3, $4, 'http://vnc.local')`,
        [desktopId, userId, now, endsAt]
      )
    }

    // Idle pause off: the session limit is enforced on its own.
    const result = await tickScheduler({
      lockClient: loop,
      idleMs: 0,
      now,
      publish: async (command) => {
        published.push(command)
      },
    })

    assert.equal(result.sessionLimited, 1)
    assert.deepEqual(
      published.map((command) => [command.action, command.desktopId]),
      [["ensure-paused", expired]]
    )
    const rows = await admin.query<{
      id: string
      status: string
      vnc_url: string | null
      session_ends_at: Date | null
    }>(
      `SELECT id, status, vnc_url, session_ends_at FROM desktop WHERE id = ANY($1)`,
      [[expired, inside]]
    )
    const byId = new Map(rows.rows.map((row) => [row.id, row]))
    assert.equal(byId.get(expired)?.status, "paused")
    assert.equal(byId.get(expired)?.vnc_url, null)
    assert.equal(byId.get(expired)?.session_ends_at, null)
    assert.equal(byId.get(inside)?.status, "running")
    const audit = await admin.query<{ tool: string; actor: string }>(
      `SELECT tool, actor FROM desktop_audit_log WHERE desktop_id = $1`,
      [expired]
    )
    assert.deepEqual(audit.rows, [
      { tool: "desktop.session-limit", actor: "system" },
    ])
  } finally {
    await admin.query(`DELETE FROM desktop WHERE id = ANY($1)`, [
      [expired, inside],
    ])
    await admin.query(`DELETE FROM "user" WHERE id = ANY($1)`, [
      [expiredUser, insideUser],
    ])
    await admin.end()
    await loop.end()
  }
})

function startNode(script: string, env: NodeJS.ProcessEnv): ChildProcess {
  return spawn(
    process.execPath,
    [
      "--experimental-strip-types",
      "--import",
      "./scripts/register-ts-hooks.mjs",
      script,
    ],
    { cwd: process.cwd(), env, stdio: ["ignore", "pipe", "pipe"] }
  )
}

function readLines(child: ChildProcess): string[] {
  const lines: string[] = []
  const push = (chunk: Buffer) => {
    for (const line of chunk.toString().split("\n")) {
      if (line.trim().length > 0) lines.push(line)
    }
  }
  child.stdout?.on("data", push)
  child.stderr?.on("data", push)
  return lines
}

async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return
  child.kill("SIGTERM")
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      child.kill("SIGKILL")
      resolve()
    }, 1000)
    child.once("exit", () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

test("two scheduler processes and one control process record one pause", async () => {
  const { createLockClient } = await import("@kompyutah/db")
  const userId = randomUUID()
  const desktopId = randomUUID()
  const admin = createLockClient()
  await admin.connect()
  const env = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    NATS_URL: process.env.NATS_URL,
    BETTER_AUTH_URL: "http://localhost:3000",
    BETTER_AUTH_SECRET: "test-secret-value",
    SCHEDULER_CONTROL_TEST: "1",
    DESKTOP_IDLE_MS: "1000",
    DESKTOP_RECONCILE_MS: "400",
  }
  const children: ChildProcess[] = []
  try {
    await admin.query(
      `INSERT INTO "user" (id, name, email, email_verified)
       VALUES ($1, 'scheduler live', $2, false)`,
      [userId, `${userId}@scheduler-live.test`]
    )
    await admin.query(
      `INSERT INTO desktop (id, user_id, status, host_id, sandbox_id, vnc_url)
       VALUES ($1, $2, 'running', 'local', $1, 'http://vnc.local')`,
      [desktopId, userId]
    )
    const { db } = await import("@kompyutah/db")
    const { eq } = await import("drizzle-orm")
    const { desktop } = await import("@kompyutah/db/schema")
    await db
      .update(desktop)
      .set({
        lastActiveAt: new Date(Date.now() - 60_000),
        status: "running",
      })
      .where(eq(desktop.id, desktopId))

    const control = startNode("apps/scheduler/src/control.ts", env)
    children.push(control)
    const controlLines = readLines(control)
    const ready = Date.now() + 5000
    while (!controlLines.some((line) => line.includes('"ready":true'))) {
      if (Date.now() > ready) {
        throw new Error(`control did not start: ${controlLines.join("\n")}`)
      }
      await new Promise((resolve) => setTimeout(resolve, 50))
    }

    const first = startNode("apps/scheduler/src/main.ts", env)
    const second = startNode("apps/scheduler/src/main.ts", env)
    children.push(first, second)
    const firstLines = readLines(first)
    const secondLines = readLines(second)

    const deadline = Date.now() + 4000
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }

    const recorded = controlLines.filter(
      (line) =>
        line.includes('"recorded":true') &&
        line.includes('"action":"ensure-paused"') &&
        line.includes(desktopId)
    )
    assert.equal(
      recorded.length,
      1,
      `${controlLines.join("\n")}\nexit ${first.exitCode} ${second.exitCode} ${control.exitCode}`
    )
    const row = await admin.query<{ status: string; host_id: string }>(
      `SELECT status, host_id FROM desktop WHERE id = $1`,
      [desktopId]
    )
    assert.equal(row.rows[0]?.status, "paused")
    assert.equal(row.rows[0]?.host_id, "local")
    const lockedTrue = [...firstLines, ...secondLines].filter((line) =>
      line.includes('"locked":true')
    )
    const lockedFalse = [...firstLines, ...secondLines].filter((line) =>
      line.includes('"locked":false')
    )
    assert.ok(lockedTrue.length >= 1)
    assert.ok(lockedFalse.length >= 1)
  } finally {
    for (const child of children) await stop(child)
    await admin.query(`DELETE FROM desktop WHERE id = $1`, [desktopId])
    await admin.query(`DELETE FROM "user" WHERE id = $1`, [userId])
    await admin.end()
  }
})
