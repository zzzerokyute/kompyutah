import assert from "node:assert/strict"
import test from "node:test"

import {
  bestGrant,
  createPaymentClient,
  PaymentServiceError,
  type Grant,
} from "./service"

const USER = "user-1"
const ORG = "org-1"
const OTHER_ORG = "org-2"

function grant(referenceId: string, plan: Grant["plan"]): Grant {
  return {
    referenceId,
    plan,
    seats: plan === "team" ? 5 : null,
    rail: plan === "team" ? "dodo" : "komp",
    startsAt: "2026-12-01T00:00:00.000Z",
    endsAt: "2027-01-01T00:00:00.000Z",
  }
}

/** A stub payment service. `answer` decides each reply; requests are kept. */
function stubService(answer: () => Response) {
  const requests: { url: string; auth: string | null }[] = []
  const fetchStub: typeof fetch = async (input, init) => {
    requests.push({
      url: String(input),
      auth: new Headers(init?.headers).get("authorization"),
    })
    return answer()
  }
  return { requests, fetchStub }
}

const ok = (grants: Grant[]) => () => Response.json({ entitlements: grants })
const down = () => new Response("unavailable", { status: 503 })

function client(fetchStub: typeof fetch, clock: { now: number }) {
  const warnings: string[] = []
  const service = createPaymentClient({
    url: "https://pay.internal/",
    token: "secret-token",
    fetch: fetchStub,
    ttlMs: 60_000,
    now: () => clock.now,
    warn: (message) => warnings.push(message),
  })
  return { service, warnings }
}

test("the service receives the bearer token and every reference id", async () => {
  const { requests, fetchStub } = stubService(ok([]))
  const { service } = client(fetchStub, { now: 0 })
  await service.entitlements([USER, ORG])
  assert.equal(requests.length, 1)
  assert.equal(requests[0]?.auth, "Bearer secret-token")
  const url = new URL(requests[0]?.url ?? "")
  assert.equal(
    url.origin + url.pathname,
    "https://pay.internal/v1/entitlements"
  )
  assert.deepEqual(url.searchParams.get("reference_ids")?.split(",").sort(), [
    ORG,
    USER,
  ])
})

test("a second read within 60 seconds is served from the cache", async () => {
  const { requests, fetchStub } = stubService(ok([grant(USER, "personal")]))
  const clock = { now: 0 }
  const { service } = client(fetchStub, clock)

  await service.entitlements([USER, ORG])
  clock.now = 59_000
  const again = await service.entitlements([ORG, USER])

  assert.equal(requests.length, 1)
  assert.equal(again[0]?.plan, "personal")

  clock.now = 61_000
  await service.entitlements([USER, ORG])
  assert.equal(requests.length, 2)
})

test("a service error serves the last known grants", async () => {
  let answer = ok([grant(USER, "personal")])
  const { fetchStub } = stubService(() => answer())
  const clock = { now: 0 }
  const { service, warnings } = client(fetchStub, clock)

  await service.entitlements([USER])
  answer = down
  clock.now = 120_000
  const first = await service.entitlements([USER])
  const second = await service.entitlements([USER])

  assert.deepEqual(
    first.map((g) => g.plan),
    ["personal"]
  )
  assert.deepEqual(
    second.map((g) => g.plan),
    ["personal"]
  )
  assert.equal(warnings.length, 1)
})

test("a malformed answer counts as an error and keeps the last known grants", async () => {
  let answer = ok([grant(USER, "personal")])
  const { fetchStub } = stubService(() => answer())
  const clock = { now: 0 }
  const { service } = client(fetchStub, clock)

  await service.entitlements([USER])
  answer = () => Response.json({ entitlements: [{ referenceId: USER }] })
  clock.now = 120_000
  const grants = await service.entitlements([USER])
  assert.deepEqual(
    grants.map((g) => g.plan),
    ["personal"]
  )
})

test("with no last known answer an outage means Free, logged once", async () => {
  const { fetchStub } = stubService(down)
  const { service, warnings } = client(fetchStub, { now: 0 })

  assert.deepEqual(await service.entitlements([USER]), [])
  assert.deepEqual(await service.entitlements([USER]), [])
  assert.equal(warnings.length, 1)
})

test("a fresh read skips the cache", async () => {
  let answer = ok([])
  const { requests, fetchStub } = stubService(() => answer())
  const clock = { now: 0 }
  const { service } = client(fetchStub, clock)

  assert.deepEqual(await service.entitlements([USER]), [])
  answer = ok([grant(USER, "personal")])
  clock.now = 1_000
  const fresh = await service.entitlements([USER], { fresh: true })

  assert.equal(requests.length, 2)
  assert.deepEqual(
    fresh.map((g) => g.plan),
    ["personal"]
  )
  const cached = await service.entitlements([USER])
  assert.deepEqual(
    cached.map((g) => g.plan),
    ["personal"]
  )
  assert.equal(requests.length, 2)
})

test("a pending card cancel keeps cancelAtNextBillingDate and cancelEndsAt", async () => {
  const { fetchStub } = stubService(() =>
    Response.json({
      entitlements: [
        {
          ...grant(USER, "personal"),
          rail: "dodo",
          cancelAtNextBillingDate: true,
          cancelEndsAt: "2027-01-01T00:00:00.000Z",
        },
      ],
    })
  )
  const { service } = client(fetchStub, { now: 0 })
  const [row] = await service.entitlements([USER])
  assert.equal(row?.cancelAtNextBillingDate, true)
  assert.equal(row?.cancelEndsAt, "2027-01-01T00:00:00.000Z")
})

test("a live grant without a pending cancel omits the cancel fields", async () => {
  const { fetchStub } = stubService(ok([grant(USER, "personal")]))
  const { service } = client(fetchStub, { now: 0 })
  const [row] = await service.entitlements([USER])
  assert.equal(row?.cancelAtNextBillingDate, undefined)
  assert.equal(row?.cancelEndsAt, undefined)
})

test("grants for references that were not asked for are ignored", async () => {
  const { fetchStub } = stubService(ok([grant("someone-else", "team")]))
  const { service } = client(fetchStub, { now: 0 })
  assert.deepEqual(await service.entitlements([USER]), [])
})

test("the higher plan wins across the user and their organizations", () => {
  const picked = bestGrant(
    [grant(USER, "personal"), grant(ORG, "team")],
    USER,
    null
  )
  assert.equal(picked?.referenceId, ORG)
  assert.equal(picked?.plan, "team")
})

test("the user's own Personal grant beats a Free organization", () => {
  const picked = bestGrant([grant(USER, "personal")], USER, ORG)
  assert.equal(picked?.referenceId, USER)
})

test("on a tie the active organization wins, then any organization over the user", () => {
  const teams = [
    grant(USER, "team"),
    grant(ORG, "team"),
    grant(OTHER_ORG, "team"),
  ]
  assert.equal(bestGrant(teams, USER, OTHER_ORG)?.referenceId, OTHER_ORG)
  assert.equal(bestGrant(teams, USER, ORG)?.referenceId, ORG)
  assert.notEqual(bestGrant(teams, USER, null)?.referenceId, USER)
})

test("no grants means no plan", () => {
  assert.equal(bestGrant([], USER, ORG), null)
})

test("a $KOMP rail that is off parses without its contract or price", async () => {
  const { fetchStub } = stubService(() =>
    Response.json({
      card: {
        enabled: true,
        plans: {
          personal: { priceCents: 1900 },
          team: { priceCents: 3900, perSeat: true },
        },
      },
      komp: {
        enabled: false,
        chainId: 4663,
        contract: null,
        token: "0x11582724a2ff273b156a88e349b453c6c4288ab4",
        discountBps: null,
        pricePerMonth: null,
        plans: ["personal"],
      },
    })
  )
  const { service } = client(fetchStub, { now: 0 })
  const offers = await service.offers()
  assert.deepEqual(offers.komp, { enabled: false })
  assert.equal(offers.card.plans.personal.priceCents, 1900)
})

test("deletion cancel confirms every open card subscription", async () => {
  const { requests, fetchStub } = stubService(() =>
    Response.json({ cancelled: true, subscriptions: ["sub_1"] })
  )
  const { service } = client(fetchStub, { now: 0 })
  await service.cancelCard(USER)
  assert.equal(requests[0]?.url, "https://pay.internal/v1/accounts/cancel-card")
})

test("the portal route returns the hosted billing URL", async () => {
  const { requests, fetchStub } = stubService(() =>
    Response.json({ portalUrl: "https://portal.example/session" })
  )
  const { service } = client(fetchStub, { now: 0 })
  const url = await service.createPortal(USER)
  assert.equal(url, "https://portal.example/session")
  assert.equal(requests[0]?.url, "https://pay.internal/v1/billing/portal")
})

test("an HTML 502 portal body is a status error without the page text", async () => {
  const { fetchStub } = stubService(
    () =>
      new Response("<!DOCTYPE html><html><body>Bad Gateway</body></html>", {
        status: 502,
        headers: { "content-type": "text/html" },
      })
  )
  const { service } = client(fetchStub, { now: 0 })
  await assert.rejects(
    () => service.createPortal(USER),
    (error: unknown) => {
      assert.ok(error instanceof PaymentServiceError)
      assert.equal(error.status, 502)
      assert.equal(error.code, null)
      assert.doesNotMatch(error.message, /html/i)
      assert.doesNotMatch(error.message, /Bad Gateway/)
      return true
    }
  )
})

test("a closed checkout keeps the payment service status and code", async () => {
  const { fetchStub } = stubService(
    () =>
      new Response(
        JSON.stringify({
          code: "CHECKOUT_CLOSED",
          message: "card checkout is closed while paid access is active",
        }),
        { status: 409, headers: { "content-type": "application/json" } }
      )
  )
  const { service } = client(fetchStub, { now: 0 })
  await assert.rejects(
    () =>
      service.checkoutCard({
        referenceId: USER,
        plan: "personal",
        customer: { email: "ada@example.com", name: "Ada" },
      }),
    (error: unknown) => {
      assert.ok(error instanceof PaymentServiceError)
      assert.equal(error.status, 409)
      assert.equal(error.code, "CHECKOUT_CLOSED")
      return true
    }
  )
})

test("a $KOMP rail that is on must carry its contract and price", async () => {
  const { fetchStub } = stubService(() =>
    Response.json({
      card: {
        enabled: true,
        plans: {
          personal: { priceCents: 1900 },
          team: { priceCents: 3900, perSeat: true },
        },
      },
      komp: {
        enabled: true,
        chainId: 4663,
        contract: null,
        token: "0x11582724a2ff273b156a88e349b453c6c4288ab4",
        discountBps: 1500,
        pricePerMonth: "1000",
        plans: ["personal"],
      },
    })
  )
  const { service } = client(fetchStub, { now: 0 })
  await assert.rejects(service.offers(), PaymentServiceError)
})

const validOffersBody = (personalPrice = 1900) => ({
  card: {
    enabled: true,
    plans: {
      personal: { priceCents: personalPrice },
      team: { priceCents: 3900, perSeat: true },
    },
  },
  komp: {
    enabled: false,
  },
})

test("offers are cached for 60s, support fresh reads, and fall back to stale on error", async () => {
  let price = 1900
  let fail = false
  const { requests, fetchStub } = stubService(() =>
    fail ? down() : Response.json(validOffersBody(price))
  )
  const clock = { now: 0 }
  const { service, warnings } = client(fetchStub, clock)

  const first = await service.offers()
  assert.equal(first.card.plans.personal.priceCents, 1900)
  assert.equal(requests.length, 1)

  price = 2100
  clock.now = 59_000
  const cached = await service.offers()
  assert.equal(cached.card.plans.personal.priceCents, 1900)
  assert.equal(requests.length, 1)

  const refreshed = await service.offers({ fresh: true })
  assert.equal(refreshed.card.plans.personal.priceCents, 2100)
  assert.equal(requests.length, 2)

  fail = true
  clock.now = 120_000
  const stale = await service.offers()
  assert.equal(stale.card.plans.personal.priceCents, 2100)
  assert.equal(requests.length, 3)
  assert.equal(warnings.length, 1)
})

test("concurrent offers calls coalesce into one HTTP request", async () => {
  let calls = 0
  let resolveFetch: ((res: Response) => void) | undefined
  const fetchStub: typeof fetch = () => {
    calls += 1
    return new Promise<Response>((resolve) => {
      resolveFetch = resolve
    })
  }
  const { service } = client(fetchStub, { now: 0 })

  const p1 = service.offers()
  const p2 = service.offers()
  assert.equal(calls, 1)
  resolveFetch?.(Response.json(validOffersBody(1900)))

  const [r1, r2] = await Promise.all([p1, p2])
  assert.equal(r1.card.plans.personal.priceCents, 1900)
  assert.equal(r2.card.plans.personal.priceCents, 1900)
})

test("concurrent entitlements calls for the same references coalesce into one HTTP request", async () => {
  let calls = 0
  let resolveFetch: ((res: Response) => void) | undefined
  const fetchStub: typeof fetch = () => {
    calls += 1
    return new Promise<Response>((resolve) => {
      resolveFetch = resolve
    })
  }
  const { service } = client(fetchStub, { now: 0 })

  const p1 = service.entitlements([USER, ORG])
  const p2 = service.entitlements([ORG, USER, USER])
  assert.equal(calls, 1)
  resolveFetch?.(Response.json({ entitlements: [grant(ORG, "team")] }))

  const [r1, r2] = await Promise.all([p1, p2])
  assert.equal(r1.length, 1)
  assert.equal(r2.length, 1)
  assert.equal(r1[0]?.referenceId, ORG)
  assert.equal(r2[0]?.referenceId, ORG)
})

test("a slower older read does not overwrite the grants a fresh read found", async () => {
  const replies: ((res: Response) => void)[] = []
  const fetchStub: typeof fetch = () =>
    new Promise<Response>((resolve) => replies.push(resolve))
  const { service } = client(fetchStub, { now: 0 })

  const older = service.entitlements([ORG])
  const fresh = service.entitlements([ORG], { fresh: true })
  replies[1]?.(Response.json({ entitlements: [grant(ORG, "team")] }))
  await fresh
  replies[0]?.(Response.json({ entitlements: [] }))
  await older

  const cached = await service.entitlements([ORG])
  assert.equal(replies.length, 2)
  assert.deepEqual(
    cached.map((g) => g.plan),
    ["team"]
  )
})
