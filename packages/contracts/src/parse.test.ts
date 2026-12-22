import assert from "node:assert/strict"
import test from "node:test"

import type {
  DesktopCommand,
  HostCapacity,
  HostGuestReply,
  HostGuestRequest,
} from "@kompyutah/domain"

import {
  cmdHostSubject,
  factDesktopSubject,
  factHostCapacitySubject,
  parseDesktopCommand,
  parseHostCapacity,
  parseHostGuestReply,
  parseHostGuestRequest,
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

test("parseDesktopCommand rejects a host guest action", () => {
  assert.throws(
    () =>
      parseDesktopCommand({
        commandId: "cmd-1",
        desktopId: "desktop-1",
        action: "status",
      }),
    { name: "Error" }
  )
})

test("file, screenshot, and snapshot requests round-trip", () => {
  const read = {
    commandId: "cmd-r",
    desktopId: "desktop-1",
    sandboxId: "desk-1",
    action: "read-file" as const,
    path: "/root/note",
  }
  const write = {
    commandId: "cmd-w",
    desktopId: "desktop-1",
    sandboxId: "desk-1",
    action: "write-file" as const,
    path: "/root/note",
    content: "",
  }
  const shot = {
    commandId: "cmd-s",
    desktopId: "desktop-1",
    sandboxId: "desk-1",
    action: "screenshot" as const,
  }
  const restore = {
    commandId: "cmd-v",
    desktopId: "desktop-1",
    action: "restore-snapshot" as const,
    snapshotId: "snap-1",
  }
  const remove = {
    commandId: "cmd-d",
    desktopId: "snap-1",
    action: "delete-snapshot" as const,
    snapshotId: "snap-1",
  }
  const upgrade = {
    commandId: "cmd-u",
    desktopId: "desktop-1",
    sandboxId: "desk-1",
    action: "upgrade" as const,
  }
  for (const request of [read, write, shot, restore, remove, upgrade]) {
    assert.deepEqual(
      parseHostGuestRequest(JSON.parse(JSON.stringify(request))),
      request
    )
  }
})

test("a file request without a path throws", () => {
  assert.throws(
    () =>
      parseHostGuestRequest({
        commandId: "cmd-1",
        desktopId: "desktop-1",
        action: "read-file",
        path: "",
      }),
    /path is missing/
  )
  assert.throws(
    () =>
      parseHostGuestRequest({
        commandId: "cmd-1",
        desktopId: "desktop-1",
        action: "write-file",
        path: "/root/note",
      }),
    /content is missing/
  )
  assert.throws(
    () =>
      parseHostGuestRequest({
        commandId: "cmd-1",
        desktopId: "desktop-1",
        action: "delete-snapshot",
      }),
    /snapshotId is missing/
  )
})

test("a shell request without a command throws", () => {
  assert.throws(
    () =>
      parseHostGuestRequest({
        commandId: "cmd-1",
        desktopId: "desktop-1",
        action: "shell",
      }),
    { name: "Error" }
  )
})

test("status, observe, and shell requests round-trip", () => {
  const status: HostGuestRequest = {
    commandId: "cmd-1",
    desktopId: "desktop-1",
    action: "status",
  }
  const observe: HostGuestRequest = {
    commandId: "cmd-2",
    desktopId: "desktop-1",
    action: "observe",
  }
  const shell: HostGuestRequest = {
    commandId: "cmd-3",
    desktopId: "desktop-1",
    action: "shell",
    command: "uname",
  }
  assert.deepEqual(
    parseHostGuestRequest(JSON.parse(JSON.stringify(status))),
    status
  )
  assert.deepEqual(
    parseHostGuestRequest(JSON.parse(JSON.stringify(observe))),
    observe
  )
  assert.deepEqual(
    parseHostGuestRequest(JSON.parse(JSON.stringify(shell))),
    shell
  )
})

test("a host reply missing phase throws", () => {
  assert.throws(() => parseHostGuestReply({ sandboxId: null }), {
    name: "Error",
  })
})

test("a running host reply requires a positive vnc port", () => {
  assert.throws(
    () => parseHostGuestReply({ sandboxId: "desk-1", phase: "running" }),
    { name: "Error" }
  )
  assert.throws(
    () =>
      parseHostGuestReply({
        sandboxId: "desk-1",
        phase: "running",
        vncPort: 0,
      }),
    { name: "Error" }
  )
  const reply: HostGuestReply = {
    sandboxId: "desk-1",
    phase: "running",
    vncPort: 20011,
  }
  assert.deepEqual(
    parseHostGuestReply(JSON.parse(JSON.stringify(reply))),
    reply
  )
})

test("a host reply round-trips", () => {
  const reply: HostGuestReply = {
    sandboxId: null,
    phase: "stopped",
    stdout: "ok",
    stderr: "",
    exitCode: 0,
  }
  assert.deepEqual(
    parseHostGuestReply(JSON.parse(JSON.stringify(reply))),
    reply
  )
})

test("a valid host capacity round-trips", () => {
  const capacity: HostCapacity = {
    hostId: "host-1",
    maxRunning: 4,
    running: 1,
    memAvailableMib: null,
    vmMemoryMib: 1536,
    vncHost: "127.0.0.1",
    seenAt: "2026-12-14T00:00:00.000Z",
  }
  const parsed = parseHostCapacity(JSON.parse(JSON.stringify(capacity)))
  assert.deepEqual(parsed, capacity)
})
