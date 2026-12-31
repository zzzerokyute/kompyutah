import assert from "node:assert/strict"
import test from "node:test"

import {
  createPaymentClient,
  PaymentServiceError,
} from "@kompyutah/billing/service"

import { PORTAL_OPEN_FAILED, readApiError } from "./api-error"
import { portalFailureResponse } from "./portal-failure"

const USER = "user-1"
const HTML_502 = `<!DOCTYPE html>
<html>
<head><title>502 Bad Gateway</title></head>
<body>
<h1>502 Bad Gateway</h1>
<p>Cloudflare</p>
</body>
</html>`

function portalClient(answer: () => Response) {
  return createPaymentClient({
    url: "https://pay.example/",
    token: "secret-token",
    fetch: async () => answer(),
  })
}

test("an HTML 502 from the payment service becomes a friendly portal message", async () => {
  const service = portalClient(
    () =>
      new Response(HTML_502, {
        status: 502,
        headers: { "content-type": "text/html" },
      })
  )

  let caught: unknown
  try {
    await service.createPortal(USER)
  } catch (error) {
    caught = error
  }

  assert.ok(caught instanceof PaymentServiceError)
  assert.equal(caught.status, 502)
  assert.equal(caught.code, null)
  assert.doesNotMatch(caught.message, /<html/i)
  assert.doesNotMatch(caught.message, /Bad Gateway/)

  const failure = portalFailureResponse(caught)
  assert.equal(failure.status, 502)
  assert.equal(failure.body.message, PORTAL_OPEN_FAILED)
  assert.equal(failure.logStatus, "502")
  assert.doesNotMatch(failure.body.message, /<html/i)

  const shown = readApiError(
    { status: failure.status, value: failure.body },
    PORTAL_OPEN_FAILED
  )
  assert.equal(shown, PORTAL_OPEN_FAILED)
})

test("a JSON portal error still maps by code", () => {
  const failure = portalFailureResponse(
    new PaymentServiceError("missing customer", 404, "NO_CUSTOMER")
  )
  assert.equal(failure.status, 404)
  assert.equal(failure.body.code, "NO_CUSTOMER")
  assert.equal(
    readApiError({ status: 404, value: failure.body }, PORTAL_OPEN_FAILED),
    "No card billing is on this account yet."
  )
})

test("readApiError never returns an HTML body", () => {
  assert.equal(
    readApiError({ status: 502, value: HTML_502 }, PORTAL_OPEN_FAILED),
    PORTAL_OPEN_FAILED
  )
  assert.equal(
    readApiError(
      {
        status: 503,
        value: { message: HTML_502 },
      },
      PORTAL_OPEN_FAILED
    ),
    PORTAL_OPEN_FAILED
  )
})
