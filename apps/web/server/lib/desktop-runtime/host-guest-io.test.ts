import assert from "node:assert/strict"
import test from "node:test"

import {
  answerGuest,
  guestErrorPayload,
} from "../../../../host-agent/src/answer"
import { parseHostGuestRequest } from "@kompyutah/contracts"
import type { HostGuestReply, HostGuestRequest } from "@kompyutah/domain"
import { DesktopRuntimeError } from "@kompyutah/guest"

import { createHostRpcMethods } from "./host-runtime-methods"

process.env.HOST_AGENT_RUNTIME = "fake"

const DESKTOP_ID = "desktop-1"
let guestCalls = 0

function ask(request: HostGuestRequest): Promise<HostGuestReply> {
  const parsed = parseHostGuestRequest(JSON.parse(JSON.stringify(request)))
  guestCalls += 1
  return answerGuest(parsed).catch((error: unknown) => {
    const payload = guestErrorPayload(error)
    if (typeof payload === "string") {
      throw new DesktopRuntimeError(payload, 502, "DESKTOP_RUNTIME_ERROR")
    }
    throw new DesktopRuntimeError(payload.message, payload.status, payload.code)
  })
}

function runtime() {
  return createHostRpcMethods({
    ask,
    desktopIdForUser: async (userId) => {
      assert.equal(userId, "user-1")
      return DESKTOP_ID
    },
    desktopIdForSandbox: async (sandboxId) => {
      assert.equal(sandboxId, `fake-${DESKTOP_ID}`)
      return DESKTOP_ID
    },
    vncHost: "127.0.0.1",
  })
}

test("write, read, screenshot, restore, and delete go through the host runtime", async () => {
  const guest = runtime()
  const sandboxId = `fake-${DESKTOP_ID}`
  await guest.writeFile(sandboxId, "/root/note", "hello")
  assert.equal(await guest.readFile(sandboxId, "/root/note"), "hello")
  await guest.writeFile(sandboxId, "/root/empty", "")
  assert.equal(await guest.readFile(sandboxId, "/root/empty"), "")

  const shot = Buffer.from(await guest.screenshot(sandboxId), "base64")
  assert.equal(shot.toString(), "PNG")
  const seen = await guest.get(sandboxId)
  assert.equal(seen?.state, "running")

  await guest.writeFile(sandboxId, "/root/note", "edited")
  const saved = await guest.snapshot(sandboxId, { name: "snap-note" })
  assert.equal(saved.snapshotId, "snap-note")
  await guest.writeFile(sandboxId, "/root/note", "after")

  const restored = await guest.restore({
    snapshotId: "snap-note",
    userId: "user-1",
  })
  assert.equal(restored.sandboxId, sandboxId)
  assert.equal(typeof restored.vncPort, "number")
  assert.equal(await guest.readFile(restored.sandboxId, "/root/note"), "edited")

  assert.equal(await guest.deleteSnapshot("missing-snap"), false)
  assert.equal(await guest.deleteSnapshot("snap-note"), true)
  assert.equal(await guest.deleteSnapshot("snap-note"), false)
  assert.equal(await guest.readFile(sandboxId, "/root/note"), "edited")
})

test("a missing file fails and an empty path never reaches the guest", async () => {
  const guest = runtime()
  const sandboxId = `fake-${DESKTOP_ID}`
  await assert.rejects(guest.readFile(sandboxId, "/root/missing"), {
    code: "MSB_READ_FAILED",
  })
  await assert.rejects(
    guest.restore({ snapshotId: "nope", userId: "user-1" }),
    {
      code: "MSB_RESTORE_FAILED",
    }
  )
  const before = guestCalls
  await assert.rejects(guest.readFile(sandboxId, ""), /path is missing/)
  assert.equal(guestCalls, before)
})
