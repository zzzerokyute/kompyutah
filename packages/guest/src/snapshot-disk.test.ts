import assert from "node:assert/strict"
import test from "node:test"

import {
  Checkpoint,
  Sandbox,
  SandboxNotFoundError,
  Snapshot,
  SnapshotNotFoundError,
} from "microsandbox"

import { createMicrosandboxRuntime } from "./microsandbox"

const original = {
  get: Sandbox.get,
  checkpointGet: Checkpoint.get,
  checkpointRemove: Checkpoint.remove,
  groupGet: Snapshot.get,
}

function runtime() {
  return createMicrosandboxRuntime({
    image: "desktop:local",
    memoryMib: 512,
    cpus: 1,
    vncHost: "127.0.0.1",
    vncBind: "127.0.0.1",
  })
}

function installCapture(status: string) {
  let askedForFull = false
  Sandbox.get = (async (name: string) => {
    if (name !== "desk-1") throw new SandboxNotFoundError(name)
    return {
      async snapshotWith(
        group: string,
        configure: (options: { full: () => unknown }) => unknown
      ) {
        const options = {
          full() {
            askedForFull = true
            if (status !== "running") {
              throw new Error("full snapshots require a running sandbox")
            }
            throw new Error(
              "full capture and fork are unavailable while managed jobs are active"
            )
          },
        }
        configure(options)
        return {
          checkpoint: { scope: "disk", reference: group, name: group },
        }
      },
    }
  }) as unknown as typeof Sandbox.get
  return () => askedForFull
}

test("a running desktop with managed jobs saves a disk checkpoint", async () => {
  const askedForFull = installCapture("running")
  try {
    const saved = await runtime().snapshot("desk-1", { name: "snap-desk" })
    assert.equal(saved.snapshotId, "snap-desk")
    assert.equal(askedForFull(), false)
  } finally {
    Sandbox.get = original.get
  }
})

test("a stopped desktop saves a disk checkpoint without a full fork", async () => {
  const askedForFull = installCapture("stopped")
  try {
    const saved = await runtime().snapshot("desk-1")
    assert.equal(saved.snapshotId, "snap-desk-1")
    assert.equal(askedForFull(), false)
  } finally {
    Sandbox.get = original.get
  }
})

test("an explicit full capture still reports the managed-job refusal", async () => {
  installCapture("running")
  try {
    await assert.rejects(
      () => runtime().snapshot("desk-1", { mode: "full" }),
      /managed jobs are active/
    )
  } finally {
    Sandbox.get = original.get
  }
})

test("delete removes the checkpoint and its group, and a second delete is false", async () => {
  const members = new Map<string, string>([["chk-1", "snap-desk"]])
  const groups = new Set<string>(["snap-desk"])
  Checkpoint.get = (async (id: string) => {
    const group = members.get(id)
    if (group === undefined) throw new SnapshotNotFoundError(id)
    return { group }
  }) as typeof Checkpoint.get
  Checkpoint.remove = (async (id: string) => {
    if (!members.has(id)) throw new SnapshotNotFoundError(id)
    members.delete(id)
  }) as typeof Checkpoint.remove
  Snapshot.get = (async (name: string) => {
    if (!groups.has(name)) throw new SnapshotNotFoundError(name)
    return {
      async remove() {
        groups.delete(name)
      },
    }
  }) as unknown as typeof Snapshot.get
  try {
    const guest = runtime()
    assert.equal(await guest.deleteSnapshot("chk-1"), true)
    assert.equal(members.has("chk-1"), false)
    assert.equal(groups.has("snap-desk"), false)
    assert.equal(await guest.deleteSnapshot("chk-1"), false)
  } finally {
    Checkpoint.get = original.checkpointGet
    Checkpoint.remove = original.checkpointRemove
    Snapshot.get = original.groupGet
  }
})

test("delete removes a group directory left after its checkpoint is already gone", async () => {
  const groups = new Set<string>(["snap-left"])
  Checkpoint.get = (async (id: string) => {
    throw new SnapshotNotFoundError(id)
  }) as typeof Checkpoint.get
  Checkpoint.remove = original.checkpointRemove
  Snapshot.get = (async (name: string) => {
    if (!groups.has(name)) throw new SnapshotNotFoundError(name)
    return {
      async remove() {
        groups.delete(name)
      },
    }
  }) as unknown as typeof Snapshot.get
  try {
    assert.equal(await runtime().deleteSnapshot("snap-left"), true)
    assert.equal(groups.has("snap-left"), false)
    assert.equal(await runtime().deleteSnapshot("snap-left"), false)
  } finally {
    Checkpoint.get = original.checkpointGet
    Checkpoint.remove = original.checkpointRemove
    Snapshot.get = original.groupGet
  }
})
