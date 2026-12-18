import assert from "node:assert/strict"
import test from "node:test"

import { cardCheckoutRequest, resolveBillingScope } from "./scope"

const USER = "user-1"
const ORG = "org-1"
const person = { email: "ada@example.com", name: "Ada" }

test("without an organization the user buys Personal for their own id", () => {
  const scope = resolveBillingScope(USER, undefined, null)
  assert.deepEqual(scope, {
    ok: true,
    kind: "user",
    referenceId: USER,
    plan: "personal",
    canManage: true,
  })
})

test("an owner or admin manages Team for the organization", () => {
  for (const role of ["owner", "admin", "member, admin"]) {
    const scope = resolveBillingScope(USER, ORG, role)
    assert.ok(scope.ok)
    assert.equal(scope.referenceId, ORG)
    assert.equal(scope.plan, "team")
    assert.equal(scope.canManage, true)
  }
})

test("a plain member sees the organization plan but cannot buy it", () => {
  const scope = resolveBillingScope(USER, ORG, "member")
  assert.ok(scope.ok)
  assert.equal(scope.canManage, false)
})

test("someone outside the organization is refused", () => {
  const scope = resolveBillingScope(USER, ORG, null)
  assert.deepEqual(scope, {
    ok: false,
    status: 403,
    code: "BILLING_FORBIDDEN",
  })
})

test("the card checkout carries the session's email and the scope's reference", () => {
  const scope = resolveBillingScope(USER, undefined, null)
  assert.ok(scope.ok)
  assert.deepEqual(cardCheckoutRequest(person, scope, 40, 0), {
    referenceId: USER,
    plan: "personal",
    customer: person,
  })
})

test("a user with no name checks out under their email", () => {
  const scope = resolveBillingScope(USER, undefined, null)
  assert.ok(scope.ok)
  const nameless = { email: "ada@example.com", name: " " }
  assert.deepEqual(
    cardCheckoutRequest(nameless, scope, undefined, 0).customer,
    {
      email: "ada@example.com",
      name: "ada@example.com",
    }
  )
})

test("a Team checkout buys at least one seat per member and at most 100", () => {
  const scope = resolveBillingScope(USER, ORG, "owner")
  assert.ok(scope.ok)
  assert.equal(cardCheckoutRequest(person, scope, 2, 7).seats, 7)
  assert.equal(cardCheckoutRequest(person, scope, 12, 7).seats, 12)
  assert.equal(cardCheckoutRequest(person, scope, 500, 7).seats, 100)
  assert.equal(cardCheckoutRequest(person, scope, undefined, 0).seats, 1)
  assert.equal(cardCheckoutRequest(person, scope, 3, 1).referenceId, ORG)
})
