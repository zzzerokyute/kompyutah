import assert from "node:assert/strict"
import test from "node:test"

import { vncPathFromDoctor } from "./doctor"

test("msb doctor failure selects the fake VNC path", () => {
  assert.equal(vncPathFromDoctor(0), "dial")
  assert.equal(vncPathFromDoctor(1), "fake")
  assert.equal(vncPathFromDoctor(null), "fake")
})
