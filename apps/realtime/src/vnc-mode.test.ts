import assert from "node:assert/strict"
import test from "node:test"

import { parseRealtimeVnc } from "./vnc-mode"

test("REALTIME_VNC defaults to dial and accepts an explicit fake", () => {
  assert.equal(parseRealtimeVnc(undefined), "dial")
  assert.equal(parseRealtimeVnc(""), "dial")
  assert.equal(parseRealtimeVnc("  dial  "), "dial")
  assert.equal(parseRealtimeVnc("fake"), "fake")
})

test("an invalid REALTIME_VNC value is rejected", () => {
  assert.throws(() => parseRealtimeVnc("msb"), {
    message: "REALTIME_VNC must be dial or fake",
  })
})
