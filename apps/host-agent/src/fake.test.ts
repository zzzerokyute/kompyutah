import assert from "node:assert/strict"
import test from "node:test"

import { answerFake } from "./fake"

test("two ensure-running commands for one desktop return the same sandbox id", () => {
  const desktopId = "desk-run"
  const first = answerFake({
    commandId: "1",
    desktopId,
    action: "ensure-running",
  })
  const second = answerFake({
    commandId: "2",
    desktopId,
    action: "ensure-running",
  })
  assert.equal(first.sandboxId, `fake-${desktopId}`)
  assert.equal(second.sandboxId, first.sandboxId)
  assert.equal(first.phase, "running")
  assert.equal(second.phase, "running")
  if (first.phase !== "running" || second.phase !== "running") {
    assert.fail("ensure-running did not report running")
  }
  assert.equal(first.vncPort, second.vncPort)
  assert.equal(Number.isInteger(first.vncPort), true)
  assert.ok(first.vncPort > 0)
})

test("a second ensure-paused leaves the fake guest paused", () => {
  const desktopId = "desk-pause"
  answerFake({
    commandId: "1",
    desktopId,
    action: "ensure-paused",
  })
  const second = answerFake({
    commandId: "2",
    desktopId,
    action: "ensure-paused",
  })
  assert.equal(second.phase, "paused")
  assert.equal(second.sandboxId, `fake-${desktopId}`)
  const status = answerFake({
    commandId: "3",
    desktopId,
    action: "status",
  })
  const observed = answerFake({
    commandId: "4",
    desktopId,
    action: "observe",
  })
  assert.equal(status.phase, "paused")
  assert.equal(status.sandboxId, second.sandboxId)
  assert.equal(observed.phase, "paused")
  assert.equal(observed.sandboxId, second.sandboxId)
})

test("shell returns ok and leaves the recorded phase", () => {
  const desktopId = "desk-shell"
  const shell = answerFake({
    commandId: "1",
    desktopId,
    action: "shell",
    command: "uname",
  })
  assert.equal(shell.stdout, "ok")
  assert.equal(shell.stderr, "")
  assert.equal(shell.exitCode, 0)
  assert.equal(shell.sandboxId, `fake-${desktopId}`)
  const status = answerFake({
    commandId: "2",
    desktopId,
    action: "status",
  })
  assert.equal(status.phase, "stopped")
})
