import assert from "node:assert/strict"
import test from "node:test"

import type * as ControlModule from "./control"

const {
  applyCheckpointMode,
  bindRestoredSandbox,
  captureMicrosandboxCheckpoint,
  KILL_STOP_TIMEOUT_MS,
  replaceDesktopSandbox,
  stopSandboxBounded,
  waitUntilSandboxStopped,
} = (await import(
  new URL("./control.ts", import.meta.url).href
)) as typeof ControlModule

test("restore does not remove the old sandbox when the new one fails", async () => {
  const calls: string[] = []
  await assert.rejects(
    () =>
      replaceDesktopSandbox({
        previousSandboxId: "desk-old",
        restore: async () => {
          calls.push("restore")
          throw new Error("restore failed")
        },
        commit: async () => {
          calls.push("commit")
        },
        removePrevious: async () => {
          calls.push("remove")
        },
      }),
    /restore failed/
  )
  assert.deepEqual(calls, ["restore"])
})

test("restore commits the new sandbox before removing the old one", async () => {
  const calls: string[] = []
  const created = await replaceDesktopSandbox({
    previousSandboxId: "desk-old",
    restore: async () => {
      calls.push("restore")
      return { sandboxId: "desk-new" }
    },
    commit: async () => {
      calls.push("commit")
    },
    removePrevious: async (sandboxId) => {
      calls.push(`remove:${sandboxId}`)
    },
  })
  assert.equal(created.sandboxId, "desk-new")
  assert.deepEqual(calls, ["restore", "commit", "remove:desk-old"])
})

test("RestoreBuilder is named, bound to 6080, restored, and detached", async () => {
  const steps: string[] = []
  await bindRestoredSandbox({
    snapshotId: "snap-1",
    name: "desk-user-r1",
    bind: "127.0.0.1",
    port: 20021,
    cpus: 2,
    memoryMib: 1536,
    open: (snapshotId) => {
      steps.push(`open:${snapshotId}`)
      return {
        name(name) {
          steps.push(`name:${name}`)
          return this
        },
        portBind(bind: string, hostPort: number, guestPort: number) {
          steps.push(`port:${bind}:${hostPort}:${guestPort}`)
          return this
        },
        cpus(count: number) {
          steps.push(`cpus:${count}`)
          return this
        },
        memory(mib: number) {
          steps.push(`memory:${mib}`)
          return this
        },
        restore: async () => {
          steps.push("restore")
          return {
            detach: async () => {
              steps.push("detach")
            },
          }
        },
      }
    },
  })
  assert.deepEqual(steps, [
    "open:snap-1",
    "name:desk-user-r1",
    "port:127.0.0.1:20021:6080",
    "cpus:2",
    "memory:1536",
    "restore",
    "detach",
  ])
})

test("filesystem capture keeps the default options and rejects a full-scoped result", async () => {
  const builder = {
    full() {
      throw new Error("filesystem mode must not call full()")
    },
  }
  assert.equal(applyCheckpointMode(builder, "filesystem"), builder)

  const disk = await captureMicrosandboxCheckpoint(
    async () => ({ checkpoint: { scope: "disk", reference: "disk-1" } }),
    "filesystem"
  )
  assert.equal(disk.snapshotId, "disk-1")

  let removed = false
  await assert.rejects(
    () =>
      captureMicrosandboxCheckpoint(
        async () => ({
          checkpoint: {
            scope: "full",
            reference: "full-1",
            remove: async () => {
              removed = true
            },
          },
        }),
        "filesystem"
      ),
    /filesystem-only checkpoint/
  )
  assert.equal(removed, true)
})

test("a full capture calls full() and keeps the returned checkpoint id", async () => {
  let askedForFull = false
  const builder = {
    full() {
      askedForFull = true
      return this
    },
  }
  assert.equal(applyCheckpointMode(builder, "full"), builder)
  assert.equal(askedForFull, true)

  const captured = await captureMicrosandboxCheckpoint(
    async () => ({ checkpoint: { scope: "full", reference: "full-2" } }),
    "full"
  )
  assert.equal(captured.snapshotId, "full-2")
})

test("kill uses a bounded stop and falls back to killWithTimeout", async () => {
  const calls: string[] = []
  const sandbox = {
    status: async () => "running",
    resume: async () => {
      calls.push("resume")
    },
    stop: async () => {
      calls.push("stop")
    },
    stopWithTimeout: async (timeoutMs: number) => {
      calls.push(`stopWithTimeout:${timeoutMs}`)
      throw new Error("timed out")
    },
    killWithTimeout: async (timeoutMs: number) => {
      calls.push(`killWithTimeout:${timeoutMs}`)
    },
  }
  await stopSandboxBounded(sandbox)
  assert.equal(KILL_STOP_TIMEOUT_MS, 30_000)
  assert.deepEqual(calls, ["stopWithTimeout:30000", "killWithTimeout:30000"])
  assert.equal(calls.includes("stop"), false)
})

test("a draining sandbox after the stop bound is a failure", async () => {
  let now = 0
  const statuses = ["draining", "draining"]
  await assert.rejects(
    () =>
      waitUntilSandboxStopped({
        requestStop: async () => undefined,
        stopWithTimeout: async () => {
          throw new Error("timeout")
        },
        status: async () => statuses.shift() ?? "draining",
        timeoutMs: 1_000,
        pollMs: 100,
        now: () => now,
        sleep: async () => {
          now = 1_000
        },
      }),
    /stayed draining after stop/
  )
})

test("a stop that reaches stopped is success even after a timeout error", async () => {
  const statuses = ["draining", "stopped"]
  await waitUntilSandboxStopped({
    requestStop: async () => undefined,
    stopWithTimeout: async () => {
      throw new Error("timeout")
    },
    status: async () => statuses.shift() ?? "stopped",
    timeoutMs: 5_000,
    pollMs: 10,
    now: () => 0,
    sleep: async () => undefined,
  })
})
