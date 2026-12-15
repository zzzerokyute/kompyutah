import assert from "node:assert/strict"
import test from "node:test"

import type { HostGuestReply, HostGuestRequest } from "@kompyutah/domain"

import { replaceDesktopSandbox } from "./control"
import { createHostRpcMethods, DesktopRuntimeError } from "./index"

test("two restores send ensure-stopped for each previous sandbox after the row moves", async () => {
  let sandboxId = "vm-1"
  let generation = 2
  const stopped: string[] = []
  const runtime = createHostRpcMethods({
    ask: async (request): Promise<HostGuestReply> => {
      if (request.action === "restore-snapshot") {
        const created = `vm-${generation}`
        generation += 1
        return { sandboxId: created, phase: "running", vncPort: 20011 }
      }
      if (request.action === "ensure-stopped") {
        stopped.push(request.sandboxId ?? "")
        return { sandboxId: request.sandboxId ?? null, phase: "stopped" }
      }
      throw new Error(request.action)
    },
    desktopIdForUser: async () => "desktop-1",
    desktopIdForSandbox: async (id) => {
      if (id !== sandboxId) {
        throw new DesktopRuntimeError(
          "No desktop row for this sandbox",
          502,
          "DESKTOP_RUNTIME_ERROR"
        )
      }
      return "desktop-1"
    },
    vncHost: "127.0.0.1",
  })

  for (let step = 0; step < 2; step += 1) {
    await replaceDesktopSandbox({
      previousSandboxId: sandboxId,
      restore: () =>
        runtime.restore({ snapshotId: "snap-disk", userId: "user-1" }),
      commit: async (created) => {
        sandboxId = created.sandboxId
      },
      removePrevious: (previous) => runtime.kill(previous, "desktop-1"),
    })
  }

  assert.deepEqual(stopped, ["vm-1", "vm-2"])
  assert.equal(sandboxId, "vm-3")
})

test("a failed restore does not stop the previous sandbox", async () => {
  const stopped: string[] = []
  const runtime = createHostRpcMethods({
    ask: async (request: HostGuestRequest): Promise<HostGuestReply> => {
      if (request.action === "ensure-stopped") {
        stopped.push(request.sandboxId ?? "")
        return { sandboxId: request.sandboxId ?? null, phase: "stopped" }
      }
      throw new DesktopRuntimeError("restore failed", 502, "MSB_RESTORE_FAILED")
    },
    desktopIdForUser: async () => "desktop-1",
    desktopIdForSandbox: async () => "desktop-1",
    vncHost: "127.0.0.1",
  })
  await assert.rejects(
    () =>
      replaceDesktopSandbox({
        previousSandboxId: "vm-1",
        restore: () =>
          runtime.restore({ snapshotId: "missing", userId: "user-1" }),
        commit: async () => {
          throw new Error("commit must not run")
        },
        removePrevious: (previous) => runtime.kill(previous, "desktop-1"),
      }),
    { code: "MSB_RESTORE_FAILED" }
  )
  assert.deepEqual(stopped, [])
})

test("a stop that fails after commit keeps the new sandbox and logs the old id", async () => {
  const lines: string[] = []
  const original = console.error
  console.error = (line: unknown) => {
    lines.push(String(line))
  }
  try {
    const created = await replaceDesktopSandbox({
      previousSandboxId: "vm-1",
      restore: async () => ({ sandboxId: "vm-2" }),
      commit: async () => {},
      removePrevious: async () => {
        throw new DesktopRuntimeError(
          "stop failed",
          502,
          "MSB_KILL_FAILED"
        )
      },
    })
    assert.equal(created.sandboxId, "vm-2")
  } finally {
    console.error = original
  }
  const logged = lines.map((line) => JSON.parse(line) as Record<string, unknown>)
  assert.equal(logged.length, 1)
  assert.equal(logged[0]?.code, "RESTORE_PREVIOUS_SANDBOX_KEPT")
  assert.equal(logged[0]?.sandboxId, "vm-1")
  assert.equal(logged[0]?.hostCode, "MSB_KILL_FAILED")
  assert.equal(logged[0]?.detail, "stop failed")
})
