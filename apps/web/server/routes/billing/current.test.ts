import assert from "node:assert/strict"
import test from "node:test"

import type { Grant } from "@kompyutah/billing"

import { billingCurrent } from "./current"

const live: Grant = {
  referenceId: "user-1",
  plan: "personal",
  seats: null,
  rail: "dodo",
  startsAt: "2026-12-01T00:00:00.000Z",
  endsAt: "2027-01-01T00:00:00.000Z",
}

test("the billing summary current plan omits cancel fields when the subscription renews", () => {
  assert.deepEqual(billingCurrent(live), {
    plan: "personal",
    rail: "dodo",
    seats: null,
    endsAt: "2027-01-01T00:00:00.000Z",
  })
})

test("the billing summary current plan passes through a pending card cancel", () => {
  assert.deepEqual(
    billingCurrent({
      ...live,
      cancelAtNextBillingDate: true,
      cancelEndsAt: "2027-01-01T00:00:00.000Z",
    }),
    {
      plan: "personal",
      rail: "dodo",
      seats: null,
      endsAt: "2027-01-01T00:00:00.000Z",
      cancelAtNextBillingDate: true,
      cancelEndsAt: "2027-01-01T00:00:00.000Z",
    }
  )
})
