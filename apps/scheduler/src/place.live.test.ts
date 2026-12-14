import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { spawn, type ChildProcess } from "node:child_process"
import { randomUUID } from "node:crypto"
import { availableParallelism } from "node:os"
import test from "node:test"
import { promisify } from "node:util"

import type { DesktopCommand, HostCapacity } from "@kompyutah/domain"

process.env.DATABASE_URL ??=
  "postgres://kompyutah:kompyutah@localhost:5432/kompyutah"
process.env.NATS_URL ??= "nats://127.0.0.1:4222"

const execFileAsync = promisify(execFile)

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

async function controlProcessCount(): Promise<number> {
  const { stdout } = await execFileAsync("ps", ["-ax", "-o", "command="])
  return stdout
    .split("\n")
    .filter((line) => line.includes("apps/scheduler/src/control.ts")).length
}

async function waitFor(
  label: string,
  ready: () => boolean,
  timeoutMs = 5_000
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!ready()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${label}`)
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

test(
  "two hosts accept eight desktops, a dead host is skipped, and the 15th start is refused",
  { timeout: 90_000 },
  async () => {
    const { connect, StringCodec } = await import("nats")
    const { natsConnectOptions } = await import("@kompyutah/contracts")
    const { cmdHostSubject } = await import("@kompyutah/contracts")
    const { createLockClient } = await import("@kompyutah/db")
    const {
      capacityIsFresh,
      HOST_CAPACITY_HEARTBEAT_MS,
      startPlacedDesktop,
      watchHostCapacity,
    } = await import("./place")
    const suffix = randomUUID()
    const hostA = `host-a-${suffix}`
    const hostB = `host-b-${suffix}`
    const userIds = Array.from({ length: 15 }, () => randomUUID())
    const admin = createLockClient()
    await admin.connect()
    const sc = StringCodec()
    const nc = await connect(natsConnectOptions())
    const book = new Map<string, HostCapacity>()
    watchHostCapacity(nc, book)
    await nc.flush()
    const children: ChildProcess[] = []
    const summary: {
      accepted: number
      eighthHost: string | null
      fifteenth: string | null
      controlProcesses: number | null
      errors: number
      uptime: string
      cores: string
    } = {
      accepted: 0,
      eighthHost: null,
      fifteenth: null,
      controlProcesses: null,
      errors: 0,
      uptime: "",
      cores: "",
    }
    try {
      const uptime = await execFileAsync("uptime")
      summary.uptime = uptime.stdout.trim()
      summary.cores = String(availableParallelism())
      const before = await controlProcessCount()
      assert.equal(before, 0, "a control process was already running")

      await admin.query(
        `INSERT INTO host (id, agent_url, vnc_host, max_running)
         VALUES ($1, 'http://127.0.0.1', '127.0.0.1', 7),
                ($2, 'http://127.0.0.1', '127.0.0.1', 7)`,
        [hostA, hostB]
      )
      for (const userId of userIds) {
        await admin.query(
          `INSERT INTO "user" (id, name, email, email_verified)
           VALUES ($1, 'placement live', $2, false)`,
          [userId, `${userId}@placement-live.test`]
        )
      }

      const controlEnv = {
        ...process.env,
        BETTER_AUTH_URL: "http://localhost:3000",
        BETTER_AUTH_SECRET: "test-secret-value",
      }
      const control = startNode("apps/scheduler/src/control.ts", controlEnv)
      children.push(control)
      const controlLines = readLines(control)
      await waitFor("control ready", () =>
        controlLines.some((line) => line.includes('"ready":true'))
      )
      summary.controlProcesses = await controlProcessCount()
      assert.equal(summary.controlProcesses, 1)

      function agentEnv(hostId: string): NodeJS.ProcessEnv {
        const env = { ...process.env }
        env.BETTER_AUTH_URL = "http://localhost:3000"
        env.BETTER_AUTH_SECRET = "test-secret-value"
        env.HOST_ID = hostId
        env.HOST_MAX_RUNNING = "7"
        env.HOST_HEARTBEAT_MS = "1000"
        env.HOST_AGENT_RUNTIME = "fake"
        env.NATS_URL = process.env.NATS_URL
        return env
      }

      const agentA = startNode("apps/host-agent/src/main.ts", agentEnv(hostA))
      const agentB = startNode("apps/host-agent/src/main.ts", agentEnv(hostB))
      children.push(agentA, agentB)
      const linesA = readLines(agentA)
      const linesB = readLines(agentB)
      await waitFor("host-a ready", () =>
        linesA.some(
          (line) => line.includes('"ready":true') && line.includes(hostA)
        )
      )
      await waitFor("host-b ready", () =>
        linesB.some(
          (line) => line.includes('"ready":true') && line.includes(hostB)
        )
      )
      await waitFor(
        "both capacity facts",
        () => book.has(hostA) && book.has(hostB),
        8_000
      )

      async function start(userId: string) {
        return startPlacedDesktop({
          userId,
          facts: book.values(),
          now: new Date(),
          heartbeatMs: HOST_CAPACITY_HEARTBEAT_MS,
          publish: async (hostId, command: DesktopCommand) => {
            nc.publish(
              cmdHostSubject(hostId),
              sc.encode(JSON.stringify(command))
            )
            await nc.flush()
          },
        })
      }

      for (let n = 1; n <= 7; n += 1) {
        const result = await start(userIds[n - 1] ?? "")
        if (!result.ok) {
          summary.errors += 1
          throw new Error(
            `start ${n} refused: ${result.message} ${JSON.stringify([...book.values()])}`
          )
        }
        assert.equal(result.hostId, hostA)
        summary.accepted += 1
        await waitFor(
          `host-a running ${n}`,
          () => book.get(hostA)?.running === n,
          8_000
        )
      }
      assert.ok(
        linesA.some(
          (line) =>
            line.includes('"capacity":true') &&
            line.includes('"running":7') &&
            line.includes(hostA)
        )
      )

      const processesAtEighth = await controlProcessCount()
      summary.controlProcesses = processesAtEighth
      assert.equal(processesAtEighth, 1)
      const eighth = await start(userIds[7] ?? "")
      if (!eighth.ok) {
        summary.errors += 1
        throw new Error(
          `8th start refused while host-b running is ${book.get(hostB)?.running}`
        )
      }
      assert.equal(eighth.hostId, hostB)
      summary.eighthHost = eighth.hostId
      summary.accepted += 1
      await waitFor(
        "host-b running 1",
        () => book.get(hostB)?.running === 1,
        8_000
      )
      assert.equal(await controlProcessCount(), 1)

      await stop(agentA)
      await waitFor(
        "host-a capacity stale",
        () => {
          const fact = book.get(hostA)
          return (
            fact !== undefined &&
            !capacityIsFresh(fact, new Date(), HOST_CAPACITY_HEARTBEAT_MS)
          )
        },
        10_000
      )
      const hostBFact = book.get(hostB)
      if (!hostBFact) throw new Error("host-b capacity fact is missing")
      assert.equal(
        capacityIsFresh(hostBFact, new Date(), HOST_CAPACITY_HEARTBEAT_MS),
        true
      )

      for (let n = 9; n <= 14; n += 1) {
        const result = await start(userIds[n - 1] ?? "")
        if (!result.ok) {
          summary.errors += 1
          throw new Error(
            `start ${n} refused on a live host: ${result.message}`
          )
        }
        assert.equal(result.hostId, hostB)
        summary.accepted += 1
        await waitFor(
          `host-b running ${n - 7}`,
          () => book.get(hostB)?.running === n - 7,
          8_000
        )
      }

      const fifteenth = await start(userIds[14] ?? "")
      assert.equal(fifteenth.ok, false)
      if (fifteenth.ok) return
      summary.fifteenth = fifteenth.message
      const placed = await admin.query<{ host_id: string; n: number }>(
        `SELECT host_id, count(*)::int AS n
         FROM desktop
         WHERE user_id = ANY($1::text[])
         GROUP BY host_id
         ORDER BY host_id`,
        [userIds.slice(0, 14)]
      )
      assert.deepEqual(
        placed.rows.map((row) => [row.host_id, row.n]),
        [
          [hostA, 7],
          [hostB, 7],
        ]
      )
      const refused = await admin.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM desktop WHERE user_id = $1`,
        [userIds[14]]
      )
      assert.equal(refused.rows[0]?.n, 0)
      const recordedRows = await admin.query<{ id: string; host_id: string }>(
        `SELECT id, host_id FROM desktop WHERE user_id = ANY($1::text[])`,
        [userIds.slice(0, 14)]
      )
      assert.equal(recordedRows.rows.length, 14)
      for (const row of recordedRows.rows) {
        assert.ok(
          controlLines.some(
            (line) =>
              line.includes('"recorded":true') &&
              line.includes('"action":"ensure-running"') &&
              line.includes(row.id) &&
              line.includes(row.host_id)
          ),
          `control missed ${row.id} on ${row.host_id}`
        )
      }
      assert.equal(summary.accepted, 14)
      assert.equal(summary.errors, 0)
      assert.equal(await controlProcessCount(), 1)
    } finally {
      console.log(JSON.stringify(summary))
      for (const child of children) await stop(child)
      await admin.query(`DELETE FROM "user" WHERE id = ANY($1::text[])`, [
        userIds,
      ])
      await admin.query(`DELETE FROM host WHERE id = ANY($1::text[])`, [
        [hostA, hostB],
      ])
      await admin.end()
      await nc.close()
      const { pool } = await import("@kompyutah/db")
      await pool.end()
    }
  }
)
