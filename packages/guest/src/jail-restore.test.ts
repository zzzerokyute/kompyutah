import assert from "node:assert/strict"
import test from "node:test"

import { DesktopRuntimeError } from "./types"
import { jailedSnapshotSelector, jailArgs } from "./jail"

const plan = { cpus: 2, memoryMib: 1536, vncBind: "127.0.0.1" }

test("jailArgs restore uses group and checkpoint flags", () => {
  const args = jailArgs(plan, "desk-b", 20_010, "home-test", {
    snapshot: { group: "snap-grp", checkpoint: "snap-member-id" },
  })
  const from = args.indexOf("--from-snapshot")
  const checkpoint = args.indexOf("--checkpoint")
  assert.ok(from >= 0)
  assert.equal(args[from + 1], "snap-grp")
  assert.ok(checkpoint >= 0)
  assert.equal(args[checkpoint + 1], "snap-member-id")
  assert.ok(!args.some((arg) => arg.includes("/var/")))
})

test("resolve exact local references and reject aliases or malformed metadata", () => {
  const id = "snap_" + "a".repeat(32)
  const reference = "/var/lib/msb/snapshots/grp/" + id
  const meta = { group: "grp", id, reference }
  for (const requested of [id, reference]) {
    assert.deepEqual(jailedSnapshotSelector(requested, meta), {
      group: "grp",
      checkpoint: id,
    })
  }
  for (const requested of ["grp", "/tmp/other", id + "1"]) {
    assert.throws(
      () => jailedSnapshotSelector(requested, meta),
      DesktopRuntimeError
    )
  }
  for (const group of [null, "", "../grp", "--flag"]) {
    assert.throws(
      () => jailedSnapshotSelector(id, { ...meta, group }),
      DesktopRuntimeError
    )
  }
  assert.throws(
    () =>
      jailedSnapshotSelector(reference, {
        ...meta,
        id: "snap_" + "b".repeat(32),
      }),
    DesktopRuntimeError
  )
})
