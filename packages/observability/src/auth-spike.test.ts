import assert from "node:assert/strict"
import test from "node:test"

import { createAuthSpikeTracker } from "./auth-spike"

test("alerts once when 401/403 volume crosses the threshold", () => {
  let now = 0
  const tracker = createAuthSpikeTracker({
    threshold: 3,
    windowMs: 1000,
    now: () => now,
  })
  assert.equal(tracker.note(200), false)
  assert.equal(tracker.note(401), false)
  assert.equal(tracker.note(403), false)
  assert.equal(tracker.note(401), true)
  assert.equal(tracker.note(401), false)
  now = 1000
  assert.equal(tracker.note(403), false)
  assert.equal(tracker.note(403), false)
  assert.equal(tracker.note(403), true)
})
