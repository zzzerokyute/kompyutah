import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { fileURLToPath } from "node:url"

import {
  billingSummaryNeedsFresh,
  cancelNotice,
  checkoutClosedCardCopy,
} from "./cancel-notice"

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

test("a scheduled cancel keeps checkout closed until access ends", () => {
  const copy = checkoutClosedCardCopy(
    {
      cancelAtNextBillingDate: true,
      cancelEndsAt: "2027-01-01T00:00:00.000Z",
      endsAt: "2027-01-01T00:00:00.000Z",
    },
    "Jan 1, 2027"
  )
  assert.match(copy, /^Access lasts until .+\. Checkout reopens after that\.$/)
  assert.doesNotMatch(copy, /Cancel from billing settings/)
})

test("a renewing card plan still tells the user to cancel from billing settings", () => {
  const copy = checkoutClosedCardCopy(
    { endsAt: "2027-01-01T00:00:00.000Z" },
    "Jan 1, 2027"
  )
  assert.match(copy, /Cancel from billing settings/)
  assert.match(copy, /Checkout stays closed while this card plan is active/)
})

test("the closed checkout notice separates the cancel line from the next sentence", () => {
  assert.match(billingSettings, /flex flex-col gap-1/)
  assert.match(billingSettings, /checkoutClosedCardCopy\(current, until\)/)
  assert.match(
    billingSettings,
    /billing-cancel-notice-closed[\s\S]*checkoutClosedCardCopy/
  )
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
