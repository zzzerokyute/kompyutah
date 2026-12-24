import assert from "node:assert/strict"
import test from "node:test"

import {
  hostCapacity,
  trackDesktopCommand,
  trackGuestRequest,
} from "./capacity"

test("two ensure-running commands for one desktop count as one running desktop", () => {
  const running = new Set<string>()
  trackDesktopCommand(running, {
    commandId: "1",
    desktopId: "desk-1",
    action: "ensure-running",
  })
  trackDesktopCommand(running, {
    commandId: "2",
    desktopId: "desk-1",
    action: "ensure-running",
  })
  assert.equal(running.size, 1)
  trackDesktopCommand(running, {
    commandId: "3",
    desktopId: "desk-2",
    action: "ensure-running",
  })
  const fact = hostCapacity({
    hostId: "host-a",
    maxRunning: 7,
    running: running.size,
    now: new Date("2026-01-01T00:00:00.000Z"),
    vncHost: "127.0.0.1",
  })
  assert.equal(fact.running, 2)
  assert.equal(fact.maxRunning, 7)
  assert.equal(fact.memAvailableMib, null)
  trackDesktopCommand(running, {
    commandId: "4",
    desktopId: "desk-1",
    action: "ensure-paused",
  })
  assert.equal(running.size, 1)
})

test("rpc ensure-running and ensure-stopped count one desktop and a repeat does not add another", () => {
  const running = new Set<string>()
  trackGuestRequest(running, {
    commandId: "1",
    desktopId: "desk-1",
    action: "ensure-running",
  })
  trackGuestRequest(running, {
    commandId: "2",
    desktopId: "desk-1",
    action: "ensure-running",
  })
  trackGuestRequest(running, {
    commandId: "3",
    desktopId: "desk-1",
    action: "status",
  })
  assert.equal(running.size, 1)
  trackGuestRequest(running, {
    commandId: "4",
    desktopId: "desk-1",
    action: "ensure-stopped",
  })
  trackGuestRequest(running, {
    commandId: "5",
    desktopId: "desk-1",
    action: "ensure-paused",
  })
  assert.equal(running.size, 0)
})

test("an upgraded desktop counts as running, since upgrade leaves it booted", () => {
  const running = new Set<string>()
  trackGuestRequest(running, {
    commandId: "1",
    desktopId: "desk-1",
    sandboxId: "sandbox-1",
    action: "upgrade",
  })
  assert.equal(running.size, 1)
})
