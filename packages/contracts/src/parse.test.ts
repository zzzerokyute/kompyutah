import assert from "node:assert/strict"
import test from "node:test"

import type { DesktopCommand, HostCapacity } from "@kompyutah/domain"

import {
  cmdHostSubject,
  factDesktopSubject,
  factHostCapacitySubject,
  parseDesktopCommand,
  parseHostCapacity,
  rpcHostSubject,
} from "./index"

test("subject builders encode the four NATS patterns and reject an empty id", () => {
  assert.equal(cmdHostSubject("host-1"), "cmd.host.host-1")
  assert.equal(rpcHostSubject("host-1"), "rpc.host.host-1")
  assert.equal(factDesktopSubject("desktop-1"), "fact.desktop.desktop-1")
  assert.equal(factHostCapacitySubject("host-1"), "fact.host.host-1.capacity")
  assert.throws(() => cmdHostSubject(""), { name: "Error" })
  assert.throws(() => rpcHostSubject(""), { name: "Error" })
  assert.throws(() => factDesktopSubject(""), { name: "Error" })
  assert.throws(() => factHostCapacitySubject(""), { name: "Error" })
})

test("a payload missing commandId throws", () => {
  assert.throws(
    () =>
      parseDesktopCommand({
        desktopId: "desktop-1",
        action: "ensure-running",
      }),
    { name: "Error" }
  )
})

test("an unknown action throws", () => {
  assert.throws(
    () =>
      parseDesktopCommand({
        commandId: "cmd-1",
        desktopId: "desktop-1",
        action: "reboot",
      }),
    { name: "Error" }
  )
})

test("a valid command round-trips", () => {
  const command: DesktopCommand = {
    commandId: "cmd-1",
    desktopId: "desktop-1",
    action: "capture-snapshot",
    snapshotId: "snap-1",
  }
  const parsed = parseDesktopCommand(JSON.parse(JSON.stringify(command)))
  assert.deepEqual(parsed, command)
})

test("a valid host capacity round-trips", () => {
  const capacity: HostCapacity = {
    hostId: "host-1",
    maxRunning: 4,
    running: 1,
    memAvailableMib: null,
    vmMemoryMib: 1536,
    seenAt: "2026-12-14T00:00:00.000Z",
  }
  const parsed = parseHostCapacity(JSON.parse(JSON.stringify(capacity)))
  assert.deepEqual(parsed, capacity)
})
