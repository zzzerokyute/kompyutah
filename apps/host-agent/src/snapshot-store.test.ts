import assert from "node:assert/strict"
import test from "node:test"

import {
  uploadSnapshot,
  type DesktopSnapshotRow,
  type SnapshotBucket,
  type SnapshotRows,
} from "./snapshot-store"

function row(name: string): DesktopSnapshotRow {
  return {
    id: "snap-1",
    desktopId: "desk-1",
    userId: "user-1",
    name,
    description: null,
    e2bSnapshotId: "checkpoint-1",
    sourceSandboxId: "sandbox-1",
    mode: "full",
    status: "ready",
  }
}

function memoryBucket(): SnapshotBucket & {
  objects: Map<string, Uint8Array>
  failNext: boolean
} {
  const objects = new Map<string, Uint8Array>()
  const bucket = {
    objects,
    failNext: false,
    async put(id: string, bytes: Uint8Array) {
      if (bucket.failNext) {
        bucket.failNext = false
        throw new Error("put failed")
      }
      objects.set(id, bytes)
    },
    async get(id: string) {
      return objects.get(id) ?? null
    },
    async delete(id: string) {
      objects.delete(id)
    },
    async count(id: string) {
      return objects.has(id) ? 1 : 0
    },
  }
  return bucket
}

test("two puts of the same snapshot id leave one object and one row", async () => {
  const bucket = memoryBucket()
  const stored = new Map<string, DesktopSnapshotRow>()
  const rows: SnapshotRows = {
    async get(id) {
      return stored.get(id) ?? null
    },
    async save(next) {
      stored.set(next.id, next)
    },
  }
  const first = new TextEncoder().encode("first-bytes")
  const second = new TextEncoder().encode("second-bytes")
  await uploadSnapshot({
    bucket,
    rows,
    row: row("first"),
    bytes: first,
  })
  await uploadSnapshot({
    bucket,
    rows,
    row: row("second"),
    bytes: second,
  })
  assert.equal(bucket.objects.size, 1)
  assert.equal(await bucket.count("snap-1"), 1)
  assert.equal(stored.size, 1)
  assert.equal(stored.get("snap-1")?.name, "second")
  assert.deepEqual(await bucket.get("snap-1"), second)
})

test("a failed put leaves the previous desktop_snapshot row in place", async () => {
  const bucket = memoryBucket()
  const stored = new Map<string, DesktopSnapshotRow>()
  const rows: SnapshotRows = {
    async get(id) {
      return stored.get(id) ?? null
    },
    async save(next) {
      stored.set(next.id, next)
    },
  }
  const first = new TextEncoder().encode("first-bytes")
  await uploadSnapshot({
    bucket,
    rows,
    row: row("kept"),
    bytes: first,
  })
  bucket.failNext = true
  const returned = await uploadSnapshot({
    bucket,
    rows,
    row: row("replaced"),
    bytes: new TextEncoder().encode("new-bytes"),
  })
  assert.equal(returned.name, "kept")
  assert.equal(stored.size, 1)
  assert.equal(stored.get("snap-1")?.name, "kept")
  assert.equal(stored.get("snap-1")?.e2bSnapshotId, "checkpoint-1")
  assert.deepEqual(await bucket.get("snap-1"), first)
  assert.equal(await bucket.count("snap-1"), 1)
})
