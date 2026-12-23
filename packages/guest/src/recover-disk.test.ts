import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, writeFile, mkdir, stat } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"

import {
  createFilesystemDiskLayout,
  runResume,
  type DiskState,
  type ResumeOps,
} from "./recover-disk"

test("filesystem layout parks a disk and restore puts the same bytes back", async () => {
  const root = await mkdtemp(join(tmpdir(), "msb-disk-"))
  try {
    const layout = createFilesystemDiskLayout(root)
    const live = join(root, "sandboxes", "desk-1")
    await mkdir(join(live, "jobs-v1", "x"), { recursive: true })
    await writeFile(join(live, "upper.ext4"), "user-files")
    await writeFile(
      join(live, "jobs-v1", "x", "output.jsonl"),
      "agent-output\n"
    )
    assert.equal(await layout.readState("desk-1"), "user-data")
    await layout.park("desk-1")
    assert.equal(await layout.readState("desk-1"), "hold")
    await mkdir(live, { recursive: true })
    await writeFile(join(live, "upper.ext4"), "empty")
    await layout.restore("desk-1")
    assert.equal(await readFile(join(live, "upper.ext4"), "utf8"), "user-files")
    const recovered = await layout.dropHold("desk-1")
    assert.equal(await layout.readState("desk-1"), "user-data")
    await assert.rejects(() => readFile(join(live, "upper.ext4.empty")))
    assert.equal(recovered, null)
    assert.equal(
      await readFile(join(live, "jobs-v1", "x", "output.jsonl"), "utf8"),
      "agent-output\n"
    )
    await assert.rejects(() => stat(join(root, "sandboxes", "desk-1.empty")))
    await assert.rejects(() => stat(join(root, "sandboxes", "desk-1.hold")))
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("disk recovery keeps the owned disk chain written after a checkpoint", async () => {
  const root = await mkdtemp(join(tmpdir(), "msb-disk-chain-"))
  try {
    const layout = createFilesystemDiskLayout(root)
    const live = join(root, "sandboxes", "desk-1")
    await mkdir(join(live, "layers"), { recursive: true })
    await writeFile(join(live, "upper.ext4"), "checkpoint-base")
    await writeFile(join(live, "root-disk.json"), '{"head":"layer-2"}')
    await writeFile(join(live, "layers", "layer.qcow2"), "writes-after-checkpoint")
    assert.equal(await layout.readState("desk-1"), "user-data")
    await layout.park("desk-1")
    await mkdir(live, { recursive: true })
    await writeFile(join(live, "upper.ext4"), "empty")
    await writeFile(join(live, "root-disk.json"), '{"head":"fresh"}')
    await layout.restore("desk-1")
    assert.equal(
      await readFile(join(live, "upper.ext4"), "utf8"),
      "checkpoint-base"
    )
    assert.equal(
      await readFile(join(live, "root-disk.json"), "utf8"),
      '{"head":"layer-2"}'
    )
    assert.equal(
      await readFile(join(live, "layers", "layer.qcow2"), "utf8"),
      "writes-after-checkpoint"
    )
    await layout.dropHold("desk-1")
    assert.equal(await layout.readState("desk-1"), "user-data")
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("a sandbox directory that only has a disk chain is still user data", async () => {
  const root = await mkdtemp(join(tmpdir(), "msb-disk-only-chain-"))
  try {
    const layout = createFilesystemDiskLayout(root)
    const live = join(root, "sandboxes", "desk-1")
    await mkdir(live, { recursive: true })
    await writeFile(join(live, "layer.qcow2"), "writes-after-checkpoint")
    assert.equal(await layout.readState("desk-1"), "user-data")
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

function harness(start: {
  registered: boolean
  disk: DiskState
  marker: string
}): {
  ops: ResumeOps
  marker: () => string
  created: () => number
  removed: () => number
} {
  let registered = start.registered
  let disk = start.disk
  let marker = start.marker
  let created = 0
  let removed = 0
  const ops: ResumeOps = {
    registered: async () => registered,
    disk: async () => disk,
    startRegistered: async () => {
      assert.equal(marker, "user-files")
      registered = true
    },
    park: async () => {
      assert.equal(disk, "user-data")
      disk = "hold"
    },
    createEmpty: async () => {
      created += 1
      registered = true
      if (disk === "absent") marker = "user-files"
      else marker = "empty"
    },
    stopKeepingDisk: async () => {
      registered = true
    },
    restoreHeldDisk: async () => {
      assert.notEqual(disk, "absent")
      marker = "user-files"
      disk = "user-data"
    },
    dropHold: async () => {
      if (disk === "hold") disk = "user-data"
      return null
    },
    unpark: async () => {
      disk = "user-data"
      marker = "user-files"
      registered = false
    },
    onFresh: () => {},
    onReattach: () => {},
  }
  return {
    ops,
    marker: () => marker,
    created: () => created,
    removed: () => removed,
  }
}

test("resume reuses a registered disk for running, paused, stopped, and crashed", async () => {
  for (const state of ["running", "paused", "stopped", "crashed"] as const) {
    const box = harness({
      registered: true,
      disk: "user-data",
      marker: "user-files",
    })
    assert.equal(await runResume(`desk-${state}`, box.ops), "start")
    assert.equal(box.marker(), "user-files")
    assert.equal(box.created(), 0)
    assert.equal(box.removed(), 0)
  }
})

test("resume reattaches an unregistered directory and does not drop the marker", async () => {
  const box = harness({
    registered: false,
    disk: "user-data",
    marker: "user-files",
  })
  assert.equal(await runResume("desk-orphan", box.ops), "reattach")
  assert.equal(box.marker(), "user-files")
  assert.equal(box.created(), 1)
  assert.equal(box.removed(), 0)
})

test("resume reattaches a hold left by an interrupted register", async () => {
  const box = harness({
    registered: false,
    disk: "hold",
    marker: "user-files",
  })
  assert.equal(await runResume("desk-hold", box.ops), "reattach")
  assert.equal(box.marker(), "user-files")
  assert.equal(box.created(), 1)
})

test("resume creates a fresh desktop only when no disk exists", async () => {
  const box = harness({
    registered: false,
    disk: "absent",
    marker: "",
  })
  let fresh = 0
  box.ops.onFresh = () => {
    fresh += 1
  }
  assert.equal(await runResume("desk-new", box.ops), "fresh")
  assert.equal(fresh, 1)
  assert.equal(box.created(), 1)
  assert.equal(box.marker(), "user-files")
})

test("two resumes of one desktop create one sandbox", async () => {
  let created = 0
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let entered = 0
  const ops: ResumeOps = {
    registered: async () => created > 0,
    disk: async () => "absent",
    startRegistered: async () => {},
    park: async () => {},
    createEmpty: async () => {
      entered += 1
      if (entered === 1) await gate
      created += 1
    },
    stopKeepingDisk: async () => {},
    restoreHeldDisk: async () => {},
    dropHold: async () => null,
    unpark: async () => {},
    onFresh: () => {},
    onReattach: () => {},
  }
  const first = runResume("desk-lock", ops)
  const second = runResume("desk-lock", ops)
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.equal(entered, 1)
  release()
  assert.deepEqual(await Promise.all([first, second]), ["fresh", "start"])
  assert.equal(created, 1)
})
