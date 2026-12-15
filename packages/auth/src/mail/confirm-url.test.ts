import assert from "node:assert/strict"
import test from "node:test"

import { magicLinkConfirmUrl } from "./confirm-url"

test("the mailed link is the confirm page and keeps the callback", () => {
  const url = magicLinkConfirmUrl(
    "http://127.0.0.1:3000/api/auth/magic-link/verify?token=abc&callbackURL=http%3A%2F%2F127.0.0.1%3A3000%2Fdesktop"
  )
  const parsed = new URL(url)
  assert.equal(parsed.pathname, "/auth/magic-link/confirm")
  assert.equal(parsed.searchParams.get("token"), "abc")
  assert.equal(
    parsed.searchParams.get("callbackURL"),
    "http://127.0.0.1:3000/desktop"
  )
  assert.equal(parsed.searchParams.get("verify"), null)
})
