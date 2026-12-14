import assert from "node:assert/strict"
import test from "node:test"

import { sandboxRefFromHostReply } from "./host-runtime-reply"

test("a running host reply keeps the sandbox id and the vnc port", () => {
  assert.deepEqual(
    sandboxRefFromHostReply({
      sandboxId: "desk-user-1",
      phase: "running",
      vncPort: 20011,
    }),
    { sandboxId: "desk-user-1", vncPort: 20011 }
  )
})

test("a paused host reply is not a started desktop", () => {
  assert.throws(
    () =>
      sandboxRefFromHostReply({
        sandboxId: "desk-user-1",
        phase: "paused",
      }),
    { name: "DesktopRuntimeError" }
  )
})
