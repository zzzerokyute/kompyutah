// The card rail as the user sees it. A signed-in user presses "Pay with Card" (recorded:
// with placeholder Dodo keys the payment service cannot open a checkout), then a
// `payment.succeeded` webhook for that user's reference, signed with the payment
// service's local Standard Webhooks key, reaches the real service, and the billing page
// turns Personal with the Card badge.
//   bash scripts/drive.sh billing-card
import { createHmac, randomBytes } from "node:crypto"
import { readFileSync } from "node:fs"
import path from "node:path"

import {
  openBilling,
  readPlanState,
  requireEnv,
  runBillingDriver,
  save,
  serverSummary,
  shot,
  signUp,
  userIdFor,
} from "./lib.mjs"
import { waitForPlan } from "./komp-flow.mjs"

function webhookKey() {
  const file = path.join(
    process.env.PAYMENT_SERVICE_DIR,
    ".cursor/skills/verify-payment-service/run/secrets.env"
  )
  const line = readFileSync(file, "utf8")
    .split("\n")
    .find((l) => l.startsWith("DODO_PAYMENTS_WEBHOOK_KEY="))
  if (!line) throw new Error(`no DODO_PAYMENTS_WEBHOOK_KEY in ${file}`)
  return line.slice(line.indexOf("=") + 1).trim()
}

// Standard Webhooks: v1 is base64(HMAC-SHA256(secret, `${id}.${timestamp}.${body}`)).
function signedDelivery(payload, key) {
  const id = `msg_${randomBytes(8).toString("hex")}`
  const timestamp = String(Math.floor(Date.now() / 1000))
  const body = JSON.stringify(payload)
  const secret = Buffer.from(key.replace(/^whsec_/, ""), "base64")
  const signature = createHmac("sha256", secret)
    .update(`${id}.${timestamp}.${body}`)
    .digest("base64")
  return {
    id,
    body,
    headers: {
      "content-type": "application/json",
      "webhook-id": id,
      "webhook-timestamp": timestamp,
      "webhook-signature": `v1,${signature}`,
    },
  }
}

function paymentSucceeded(referenceId, email) {
  const now = new Date().toISOString()
  return {
    business_id: "bus_local_verify",
    type: "payment.succeeded",
    timestamp: now,
    data: {
      payload_type: "Payment",
      payment_id: `pay_local_${randomBytes(6).toString("hex")}`,
      business_id: "bus_local_verify",
      created_at: now,
      currency: "USD",
      total_amount: 1900,
      tax: null,
      metadata: { reference_id: referenceId, plan: "personal" },
      subscription_id: null,
      subscription_ids: [],
      customer: { customer_id: "cus_local_verify", email, name: "Verify" },
      status: "succeeded",
    },
  }
}

await runBillingDriver("billing-card", async (run) => {
  const { page, log, dir, check, summary } = run
  requireEnv("PAYMENT_SERVICE_DIR", "PAYMENT_SERVICE_URL", "DATABASE_URL")
  const email = await signUp(page, log)
  const userId = await userIdFor(email)
  Object.assign(summary, { email, userId })
  await openBilling(page, log)
  const before = await readPlanState(page)
  check("a new user starts on Free", before.plan === "free", before.text)
  await shot(page, dir, "1-billing-free")

  const button = page.getByRole("button", { name: "Pay with Card" })
  check("Pay with Card is enabled", await button.isEnabled())
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/billing/checkout/card") &&
      r.request().method() === "POST",
    { timeout: 60_000 }
  )
  await button.click()
  const answer = await response
  const answerBody = await answer.json().catch(() => null)
  await page.waitForTimeout(1500)
  const shown = await page
    .locator("[data-slot=card]", { hasText: "Pay with Card" })
    .locator(".text-destructive")
    .allInnerTexts()
  const buttonRecord = {
    status: answer.status(),
    body: answerBody,
    pageShows: shown,
    urlAfter: page.url(),
    dodoKeys: process.env.DODO_PAYMENTS_API_KEY
      ? "user supplied"
      : "placeholder",
  }
  save(dir, "pay-with-card-button.json", buttonRecord)
  log(`Pay with Card: ${JSON.stringify(buttonRecord)}`)
  await shot(page, dir, "2-pay-with-card-clicked")

  const delivery = signedDelivery(paymentSucceeded(userId, email), webhookKey())
  const posted = await fetch(
    `${process.env.PAYMENT_SERVICE_URL.replace(/\/$/, "")}/webhooks/dodo`,
    {
      method: "POST",
      headers: delivery.headers,
      body: delivery.body,
    }
  )
  const postedBody = await posted.json().catch(() => null)
  save(dir, "webhook.json", {
    webhookId: delivery.id,
    referenceId: userId,
    status: posted.status,
    body: postedBody,
  })
  check(
    "the payment service accepted the signed payment.succeeded",
    posted.status === 200,
    { status: posted.status, body: postedBody }
  )

  const { state, seconds } = await waitForPlan(
    page,
    (s) => s.plan === "personal",
    { reload: true }
  )
  save(dir, "plan-after.json", state)
  check(
    "the page shows Personal with the Card badge",
    state?.plan === "personal" && state?.rail === "card",
    { text: state?.text, seconds }
  )
  const server = await serverSummary(page)
  save(dir, "server-summary.json", server)
  check(
    "the server's billing summary has a personal grant on the dodo (card) rail",
    server.current?.plan === "personal" && server.current?.rail === "dodo",
    server.current
  )
  check(
    "Personal lifts the snapshot limit from 1 to 10",
    before.snapshotLimit === 1 && state?.snapshotLimit === 10,
    { before: before.snapshotLimit, after: state?.snapshotLimit }
  )
  await shot(page, dir, "3-billing-personal-card")
})
