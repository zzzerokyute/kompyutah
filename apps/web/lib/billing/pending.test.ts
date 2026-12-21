import assert from "node:assert/strict"
import test from "node:test"

import { planEnd, planEndMoved } from "./pending"

const JAN = "2027-01-17T09:34:19.775Z"
const FEB = "2027-02-16T09:34:19.775Z"

test("a plan end Eden parsed into a Date is the same end as its ISO string", () => {
  assert.equal(planEnd(new Date(JAN)), JAN)
  assert.equal(planEndMoved(new Date(JAN), planEnd(new Date(JAN))), false)
  assert.equal(planEndMoved(new Date(JAN), JAN), false)
})

test("the plan end moved once a payment extends it", () => {
  assert.equal(planEndMoved(new Date(FEB), JAN), true)
  assert.equal(planEndMoved(new Date(JAN), null), true)
})

test("no plan end means nothing landed", () => {
  assert.equal(planEndMoved(null, null), false)
  assert.equal(planEndMoved(undefined, JAN), false)
  assert.equal(planEnd("not a date"), null)
})
