import assert from "node:assert/strict"
import test from "node:test"

import { DELETION_CANCEL_WAIT } from "./cancel-card-for-deletion"

test("deletion waits with a clear message when card cancel fails", () => {
  assert.match(DELETION_CANCEL_WAIT, /card subscription could not be cancelled/)
})
