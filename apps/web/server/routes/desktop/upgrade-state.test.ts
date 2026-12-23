import assert from "node:assert/strict"
import test from "node:test"

import {
  DESKTOP_UPGRADE_RPC_TIMEOUT_MS,
  HOST_RPC_TIMEOUT_MS,
} from "../../lib/desktop-runtime/host-rpc-outcome"
import {
  desktopUpdateOffer,
  imageVersionAfterBoot,
  imageVersionAfterRestore,
  isNewerImage,
  sessionEndsAtDuringUpgrade,
  upgradeClaimHeld,
} from "./upgrade-state"

const NOW = new Date("2026-12-22T12:00:00.000Z")
const v1 = { status: "running", sandboxId: "desk-1", imageVersion: "1" }

function offered(
  row: typeof v1 | { status: string; sandboxId: null; imageVersion: string },
  options: { runtimeCanUpgrade?: boolean; latestVersion?: string } = {}
): boolean {
  return desktopUpdateOffer({ row, runtimeCanUpgrade: true, ...options })
    .available
}

test("a v1 desktop is offered the v2 image", () => {
  assert.equal(offered(v1), true)
})

test("no update is offered when there is nothing the upgrade could do", () => {
  assert.equal(offered({ ...v1, sandboxId: null }), false)
  assert.equal(offered({ ...v1, imageVersion: "2" }), false)
  assert.equal(offered({ ...v1, status: "upgrading" }), false)
  assert.equal(
    desktopUpdateOffer({ row: null, runtimeCanUpgrade: true }).available,
    false
  )
})

test("a runtime that cannot upgrade offers no update", () => {
  assert.equal(offered(v1, { runtimeCanUpgrade: false }), false)
})

test("an older image is not an update", () => {
  assert.equal(
    offered({ ...v1, imageVersion: "2" }, { latestVersion: "1" }),
    false
  )
  assert.equal(isNewerImage("10", "9"), true)
  assert.equal(isNewerImage("9", "10"), false)
})

test("a first boot records the current image and a resume keeps the recorded one", () => {
  const boot = { recorded: "1", latest: "2" }
  assert.equal(imageVersionAfterBoot({ ...boot, provisioned: true }), "2")
  assert.equal(imageVersionAfterBoot({ ...boot, provisioned: false }), "1")
})

test("restoring a v1 checkpoint records version 1 so the v2 update is offered again", () => {
  assert.equal(imageVersionAfterRestore("1\n"), "1")
  assert.equal(imageVersionAfterRestore(""), "1")
  assert.equal(imageVersionAfterRestore(null), "1")
  assert.equal(
    offered({ ...v1, imageVersion: imageVersionAfterRestore("1") }),
    true
  )
})

test("restoring a v2 checkpoint records version 2", () => {
  assert.equal(imageVersionAfterRestore("2\n"), "2")
  assert.equal(
    offered({ ...v1, imageVersion: imageVersionAfterRestore("2") }),
    false
  )
})

test("a claim outlasts the upgrade call and the calls around it, then expires", () => {
  const heldAfter = (ms: number) =>
    upgradeClaimHeld(
      { status: "upgrading", updatedAt: new Date(NOW.getTime() - ms) },
      NOW
    )
  assert.equal(
    heldAfter(DESKTOP_UPGRADE_RPC_TIMEOUT_MS + HOST_RPC_TIMEOUT_MS),
    true
  )
  assert.equal(heldAfter(60 * 60_000), false)
  assert.equal(
    upgradeClaimHeld({ status: "running", updatedAt: NOW }, NOW),
    false
  )
})

test("an upgrade that leaves a desktop running always leaves a session limit", () => {
  const own = new Date(NOW.getTime() + 60_000)
  const fresh = new Date(NOW.getTime() + 3_600_000)
  const during = (status: string, sessionEndsAt: Date | null) =>
    sessionEndsAtDuringUpgrade({ status, sessionEndsAt }, NOW, 3_600)
  assert.deepEqual(during("running", own), own)
  assert.deepEqual(during("running", null), fresh)
  assert.deepEqual(during("paused", new Date(NOW.getTime() - 1)), fresh)
})
