import assert from "node:assert/strict"
import test from "node:test"

import { mapCloudflareFailure, sendCloudflareEmail } from "./cloudflare"
import { backendFor, readMailMode } from "./policy"

test("cloudflare error codes map to typed results", () => {
  assert.equal(
    mapCloudflareFailure(400, { errors: [{ code: 10208 }] }),
    "recipient_not_verified"
  )
  assert.equal(
    mapCloudflareFailure(400, { errors: [{ code: 10204 }] }),
    "domain_not_onboarded"
  )
  assert.equal(
    mapCloudflareFailure(400, { errors: [{ code: 10206 }] }),
    "setup_in_progress"
  )
  assert.equal(
    mapCloudflareFailure(429, { errors: [{ code: 10208 }] }),
    "throttled"
  )
  assert.equal(
    mapCloudflareFailure(500, { errors: [{ code: 999 }] }),
    "rejected"
  )
})

test("sendCloudflareEmail posts the message and returns the mapped code", async () => {
  const calls: Array<{ url: string; authorization: string; body: unknown }> = []
  const result = await sendCloudflareEmail(
    { to: "a@example.invalid", subject: "code", text: "code 123456" },
    {
      accountId: "account",
      token: "secret-token",
      from: "no-reply@example.invalid",
    },
    async (url, init) => {
      calls.push({
        url: String(url),
        authorization: new Headers(init?.headers).get("authorization") ?? "",
        body: JSON.parse(String(init?.body)),
      })
      return new Response(JSON.stringify({ errors: [{ code: 10208 }] }), {
        status: 403,
      })
    }
  )
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.code, "recipient_not_verified")
  assert.equal(result.status, 403)
  assert.equal(calls.length, 1)
  assert.match(calls[0].url, /\/accounts\/account\/email\/sending\/send$/)
  assert.equal(calls[0].authorization, "Bearer secret-token")
  assert.deepEqual(calls[0].body, {
    to: "a@example.invalid",
    from: "no-reply@example.invalid",
    subject: "code",
    text: "code 123456",
  })
})

test("capture stays off unless the flag and token are both set, and production refuses it", () => {
  assert.equal(readMailMode({}).capture, false)
  assert.equal(readMailMode({ MAIL_CAPTURE_TOKEN: "secret" }).capture, false)
  assert.equal(readMailMode({ MAIL_CAPTURE: "on" }).capture, false)
  const on = readMailMode({
    MAIL_CAPTURE: "on",
    MAIL_CAPTURE_TOKEN: "secret",
  })
  assert.equal(on.capture, true)
  const refused = readMailMode({
    MAIL_CAPTURE: "on",
    MAIL_CAPTURE_TOKEN: "secret",
    KOMPYUTAH_DEPLOYMENT: "production",
    CF_ACCOUNT_ID: "account",
    CF_EMAIL_API_TOKEN: "token",
    CF_EMAIL_FROM: "from@example.invalid",
  })
  assert.equal(refused.capture, false)
  assert.equal(refused.captureRefused, true)
  assert.equal(backendFor(refused, "person@example.invalid"), "cloudflare")
})

test("an allowlisted recipient uses cloudflare while capture is on", () => {
  const mode = readMailMode({
    MAIL_CAPTURE: "on",
    MAIL_CAPTURE_TOKEN: "secret",
    MAIL_REAL_RECIPIENTS: "Human@Example.invalid",
    CF_ACCOUNT_ID: "account",
    CF_EMAIL_API_TOKEN: "token",
    CF_EMAIL_FROM: "from@example.invalid",
  })
  assert.equal(backendFor(mode, "agent@example.invalid"), "capture")
  assert.equal(backendFor(mode, "human@example.invalid"), "cloudflare")
})
