import assert from "node:assert/strict"
import test from "node:test"

import {
  cardCheckoutEmailReady,
  cardCheckoutRequest,
  isPlaceholderEmail,
  resolveBillingScope,
  teamCardCheckoutClosed,
} from "./scope"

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
  assert.deepEqual(cardCheckoutRequest(person, scope), {
    referenceId: USER,
    plan: "personal",
    customer: person,
  })
})

test("a user with no name checks out under their email", () => {
  const scope = resolveBillingScope(USER, undefined, null)
  assert.ok(scope.ok)
  const nameless = { email: "ada@example.com", name: " " }
  assert.deepEqual(cardCheckoutRequest(nameless, scope).customer, {
    email: "ada@example.com",
    name: "ada@example.com",
  })
})

test("Team card checkout is closed for an organization scope", () => {
  const scope = resolveBillingScope(USER, ORG, "owner")
  assert.ok(scope.ok)
  assert.equal(teamCardCheckoutClosed(scope), true)
  assert.throws(
    () => cardCheckoutRequest(person, scope),
    /Team card checkout is closed/
  )
})

test("Personal card checkout stays open for the signed-in user", () => {
  const scope = resolveBillingScope(USER, undefined, null)
  assert.ok(scope.ok)
  assert.equal(teamCardCheckoutClosed(scope), false)
})

test("placeholder and unverified emails cannot start card checkout", () => {
  assert.equal(isPlaceholderEmail("user@x.invalid"), true)
  assert.equal(isPlaceholderEmail("Ada@Example.INVALID"), true)
  assert.equal(isPlaceholderEmail("ada@example.com"), false)
  assert.equal(
    cardCheckoutEmailReady({
      email: "ada@example.com",
      emailVerified: true,
    }),
    true
  )
  assert.equal(
    cardCheckoutEmailReady({
      email: "ada@example.com",
      emailVerified: false,
    }),
    false
  )
  assert.equal(
    cardCheckoutEmailReady({
      email: "user@x.invalid",
      emailVerified: true,
    }),
    false
  )
})
