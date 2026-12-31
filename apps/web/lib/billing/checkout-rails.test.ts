import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { fileURLToPath } from "node:url"

import { checkoutRails, kompPaysPersonal } from "./checkout-rails"

const billingSettings = readFileSync(
  fileURLToPath(
    new URL(
      "../../components/auth/billing/billing-settings.tsx",
      import.meta.url
    )
  ),
  "utf8"
)

test("Personal with card off and $KOMP on hides card and uses one column", () => {
  assert.deepEqual(
    checkoutRails({
      plan: "personal",
      cardEnabled: false,
      kompEnabled: true,
      kompPaysPersonal: true,
    }),
    {
      showCard: false,
      showKomp: true,
      showTeamComingSoon: false,
      columns: 1,
    }
  )
})

test("Personal with both rails on keeps the two-column grid", () => {
  assert.deepEqual(
    checkoutRails({
      plan: "personal",
      cardEnabled: true,
      kompEnabled: true,
      kompPaysPersonal: true,
    }),
    {
      showCard: true,
      showKomp: true,
      showTeamComingSoon: false,
      columns: 2,
    }
  )
})

test("Team stays closed when the card rail is off", () => {
  assert.deepEqual(
    checkoutRails({
      plan: "team",
      cardEnabled: false,
      kompEnabled: true,
      kompPaysPersonal: true,
    }),
    {
      showCard: false,
      showKomp: false,
      showTeamComingSoon: true,
      columns: 1,
    }
  )
})

test("Team stays closed when the card rail is on", () => {
  assert.deepEqual(
    checkoutRails({
      plan: "team",
      cardEnabled: true,
      kompEnabled: true,
      kompPaysPersonal: true,
    }),
    {
      showCard: false,
      showKomp: false,
      showTeamComingSoon: true,
      columns: 1,
    }
  )
})

test("Personal with card on and $KOMP off still shows both columns", () => {
  assert.deepEqual(
    checkoutRails({
      plan: "personal",
      cardEnabled: true,
      kompEnabled: false,
      kompPaysPersonal: false,
    }),
    {
      showCard: true,
      showKomp: true,
      showTeamComingSoon: false,
      columns: 2,
    }
  )
})

test("$KOMP pays Personal only when that plan is in the offer", () => {
  assert.equal(kompPaysPersonal({ enabled: true, plans: ["personal"] }), true)
  assert.equal(kompPaysPersonal({ enabled: false }), false)
  assert.equal(kompPaysPersonal({ enabled: true, plans: [] }), false)
})

test("billing settings render Pay with Card only when the card rail is on", () => {
  assert.match(billingSettings, /rails\.showCard && summary\.cardEmailReady/)
  assert.match(billingSettings, /<PayWithCard/)
  assert.doesNotMatch(
    billingSettings,
    /<div className="grid gap-3 md:grid-cols-2">\s*<PayWithCard/
  )
  assert.doesNotMatch(
    billingSettings,
    /Card payments are unavailable right now/
  )
})

test("Team checkout shows the coming-soon state", () => {
  assert.match(billingSettings, /billing-team-coming-soon/)
  assert.match(billingSettings, /Team plans are coming later/)
})

test("card checkout asks for a verified real email", () => {
  assert.match(billingSettings, /billing-card-email-required/)
  assert.match(billingSettings, /summary\.cardEmailReady/)
})

test("billing settings offer the card portal for period-end cancel", () => {
  assert.match(billingSettings, /billing-card-portal/)
  assert.match(billingSettings, /Manage card billing/)
  assert.match(billingSettings, /api\.billing\.portal\.post/)
})

test("paid access closes checkout on the billing page", () => {
  assert.match(billingSettings, /billing-checkout-closed/)
  assert.match(billingSettings, /if \(summary\.current\)/)
  assert.doesNotMatch(billingSettings, /Extend your plan/)
})
