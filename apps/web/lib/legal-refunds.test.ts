import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { fileURLToPath } from "node:url"

const refunds = readFileSync(
  fileURLToPath(
    new URL("../app/(marketing)/legal/refunds/page.tsx", import.meta.url)
  ),
  "utf8"
)

test("the refunds page uses vendor-neutral copy and the support email", () => {
  assert.match(refunds, /contact@kompyutah.com/)
  assert.match(refunds, /first card payment within 7 days/)
  assert.match(refunds, /end of the period you already paid for/)
  assert.doesNotMatch(refunds, /Dodo/)
})
