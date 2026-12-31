import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { fileURLToPath } from "node:url"

import { billingSummaryNeedsFresh, cancelNotice } from "./cancel-notice"

const billingSettings = readFileSync(
  fileURLToPath(
    new URL(
      "../../components/auth/billing/billing-settings.tsx",
      import.meta.url
    )
  ),
  "utf8"
)

test("a pending card cancel renders the period-end notice", () => {
  const notice = cancelNotice({
    cancelAtNextBillingDate: true,
    cancelEndsAt: "2027-01-01T00:00:00.000Z",
    endsAt: "2027-01-01T00:00:00.000Z",
  })
  assert.ok(notice)
  assert.match(notice, /^Cancels on .+\. It won't renew\.$/)
})

test("a renewing plan has no cancel notice", () => {
  assert.equal(
    cancelNotice({
      endsAt: "2027-01-01T00:00:00.000Z",
    }),
    null
  )
})

test("billing settings show the cancel notice on the plan card and the closed checkout", () => {
  assert.match(billingSettings, /billing-cancel-notice/)
  assert.match(billingSettings, /billing-cancel-notice-closed/)
  assert.match(billingSettings, /cancelNotice\(current\)/)
  assert.match(billingSettings, /Manage card billing/)
  assert.match(billingSettings, /if \(summary\.current\)/)
})

test("the billing summary refreshes after the portal, on focus, or a return query", () => {
  assert.equal(
    billingSummaryNeedsFresh({
      polling: false,
      returnedFromPortal: true,
      search: "",
    }),
    true
  )
  assert.equal(
    billingSummaryNeedsFresh({
      polling: false,
      returnedFromPortal: false,
      search: "?status=succeeded",
    }),
    true
  )
  assert.equal(
    billingSummaryNeedsFresh({
      polling: false,
      returnedFromPortal: false,
      search: "",
    }),
    false
  )
  assert.match(billingSettings, /refetchOnWindowFocus: true/)
  assert.match(billingSettings, /visibilitychange/)
  assert.match(billingSettings, /consumePortalReturn/)
})
