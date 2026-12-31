import { PLAN_RANK } from "@kompyutah/plans"

export type PaidPlan = "personal" | "team"
export type Rail = "dodo" | "komp"
export type Address = `0x${string}`

export type Grant = {
  referenceId: string
  plan: PaidPlan
  seats: number | null
  rail: Rail
  startsAt: string
  endsAt: string
  /** Present only while a live card subscription is set to cancel at period end. */
  cancelAtNextBillingDate?: true
  cancelEndsAt?: string
}

export type Offers = {
  card: {
    enabled: boolean
    plans: {
      personal: { priceCents: number }
      team: { priceCents: number; perSeat: true }
    }
  }
  /** Contract, discount and price exist only while the rail is on. */
  komp:
    | {
        enabled: true
        chainId: number
        contract: Address
        token: Address
        discountBps: number
        pricePerMonth: string
        plans: "personal"[]
      }
    | { enabled: false }
}

export type CardCheckoutRequest = {
  referenceId: string
  plan: PaidPlan
  seats?: number
  customer: { email: string; name: string }
}

export type KompCheckoutRequest = {
  referenceId: string
  plan: "personal"
  months: number
}

export type KompQuote = {
  chainId: number
  contract: Address
  token: Address
  accountId: `0x${string}`
  months: number
  pricePerMonth: string
  totalAmount: string
}

export class PaymentServiceError extends Error {
  readonly status: number | null
  readonly code: string | null
  constructor(
    message: string,
    status: number | null = null,
    code: string | null = null
  ) {
    super(message)
    this.name = "PaymentServiceError"
    this.status = status
    this.code = code
  }
}

type Json = Record<string, unknown>

function bad(what: string): never {
  throw new PaymentServiceError(`payment service sent a malformed ${what}`)
}

async function readPaymentBody(
  res: Response
): Promise<{ json: unknown; parsed: boolean }> {
  let text: string
  try {
    text = await res.text()
  } catch {
    return { json: undefined, parsed: false }
  }
  if (text.trim() === "") return { json: undefined, parsed: false }
  try {
    return { json: JSON.parse(text) as unknown, parsed: true }
  } catch {
    return { json: undefined, parsed: false }
  }
}

function paymentServiceFailure(
  res: Response,
  path: string,
  body: { json: unknown; parsed: boolean }
): PaymentServiceError {
  const fallback = `payment service answered ${res.status} on ${path.split("?")[0]}`
  if (
    body.parsed &&
    typeof body.json === "object" &&
    body.json !== null &&
    !Array.isArray(body.json)
  ) {
    const record = body.json as { code?: unknown; message?: unknown }
    const code = typeof record.code === "string" ? record.code : null
    const message =
      typeof record.message === "string" && record.message !== ""
        ? record.message
        : fallback
    return new PaymentServiceError(message, res.status, code)
  }
  return new PaymentServiceError(fallback, res.status)
}

function obj(value: unknown, what: string): Json {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    bad(what)
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- checked to be a non-array object above
  return value as Json
}

function str(value: unknown, what: string): string {
  if (typeof value !== "string" || value === "") bad(what)
  return value
}

function int(value: unknown, what: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) bad(what)
  return value
}

function bool(value: unknown, what: string): boolean {
  if (typeof value !== "boolean") bad(what)
  return value
}

function time(value: unknown, what: string): string {
  const text = str(value, what)
  if (Number.isNaN(Date.parse(text))) bad(what)
  return text
}

function wei(value: unknown, what: string): string {
  const text = str(value, what)
  if (!/^\d+$/.test(text)) bad(what)
  return text
}

function hex(value: unknown, bytes: number, what: string): `0x${string}` {
  const text = str(value, what)
  if (!new RegExp(`^0x[0-9a-fA-F]{${bytes * 2}}$`).test(text)) bad(what)
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the pattern above checks the 0x prefix
  return text as `0x${string}`
}

function plan(value: unknown, what: string): PaidPlan {
  if (value === "personal" || value === "team") return value
  return bad(what)
}

function rail(value: unknown, what: string): Rail {
  if (value === "dodo" || value === "komp") return value
  return bad(what)
}

function pendingCancel(
  row: Json,
  endsAt: string
): Pick<Grant, "cancelAtNextBillingDate" | "cancelEndsAt"> {
  if (
    row.cancelAtNextBillingDate === undefined &&
    row.cancelEndsAt === undefined
  ) {
    return {}
  }
  if (row.cancelAtNextBillingDate !== true) {
    if (row.cancelEndsAt !== undefined) {
      bad("entitlement cancelAtNextBillingDate")
    }
    return {}
  }
  return {
    cancelAtNextBillingDate: true,
    cancelEndsAt:
      row.cancelEndsAt === undefined
        ? endsAt
        : time(row.cancelEndsAt, "entitlement cancelEndsAt"),
  }
}

export function parseGrants(body: unknown): Grant[] {
  const list = obj(body, "entitlements response").entitlements
  if (!Array.isArray(list)) bad("entitlements list")
  return list.map((entry): Grant => {
    const row = obj(entry, "entitlement")
    const endsAt = time(row.endsAt, "entitlement endsAt")
    return {
      referenceId: str(row.referenceId, "entitlement referenceId"),
      plan: plan(row.plan, "entitlement plan"),
      seats: row.seats === null ? null : int(row.seats, "entitlement seats"),
      rail: rail(row.rail, "entitlement rail"),
      startsAt: time(row.startsAt, "entitlement startsAt"),
      endsAt,
      ...pendingCancel(row, endsAt),
    }
  })
}

export function parseOffers(body: unknown): Offers {
  const root = obj(body, "offers response")
  const card = obj(root.card, "card offer")
  const cardPlans = obj(card.plans, "card plans")
  const komp = obj(root.komp, "komp offer")
  return {
    card: {
      enabled: bool(card.enabled, "card enabled"),
      plans: {
        personal: {
          priceCents: int(
            obj(cardPlans.personal, "card personal plan").priceCents,
            "card personal price"
          ),
        },
        team: {
          priceCents: int(
            obj(cardPlans.team, "card team plan").priceCents,
            "card team price"
          ),
          perSeat: true,
        },
      },
    },
    komp: bool(komp.enabled, "komp enabled")
      ? parseKompOffer(komp)
      : { enabled: false },
  }
}

function parseKompOffer(komp: Json): Offers["komp"] {
  const discountBps = int(komp.discountBps, "komp discountBps")
  if (discountBps < 0 || discountBps > 10_000) bad("komp discountBps")
  return {
    enabled: true,
    chainId: int(komp.chainId, "komp chainId"),
    contract: hex(komp.contract, 20, "komp contract"),
    token: hex(komp.token, 20, "komp token"),
    discountBps,
    pricePerMonth: wei(komp.pricePerMonth, "komp pricePerMonth"),
    plans:
      Array.isArray(komp.plans) && komp.plans.includes("personal")
        ? ["personal"]
        : [],
  }
}

export function parseCheckoutUrl(body: unknown): string {
  const url = str(obj(body, "card checkout").checkoutUrl, "checkoutUrl")
  if (!url.startsWith("https://") && !url.startsWith("http://")) {
    bad("checkoutUrl")
  }
  return url
}

export function parsePortalUrl(body: unknown): string {
  const url = str(obj(body, "billing portal").portalUrl, "portalUrl")
  if (!url.startsWith("https://") && !url.startsWith("http://")) {
    bad("portalUrl")
  }
  return url
}

export function parseKompQuote(body: unknown): KompQuote {
  const root = obj(body, "komp checkout")
  return {
    chainId: int(root.chainId, "quote chainId"),
    contract: hex(root.contract, 20, "quote contract"),
    token: hex(root.token, 20, "quote token"),
    accountId: hex(root.accountId, 32, "quote accountId"),
    months: int(root.months, "quote months"),
    pricePerMonth: wei(root.pricePerMonth, "quote pricePerMonth"),
    totalAmount: wei(root.totalAmount, "quote totalAmount"),
  }
}

/**
 * The best live grant across a user's own reference and their organizations.
 * Higher plan wins. On a tie, the active organization wins, then any
 * organization over the user's own grant.
 */
export function bestGrant(
  grants: readonly Grant[],
  userId: string,
  activeOrganizationId?: string | null
): Grant | null {
  const score = (grant: Grant) =>
    PLAN_RANK[grant.plan] * 4 +
    (activeOrganizationId && grant.referenceId === activeOrganizationId
      ? 2
      : grant.referenceId === userId
        ? 0
        : 1)
  let best: Grant | null = null
  for (const grant of grants) {
    if (!best || score(grant) > score(best)) best = grant
  }
  return best
}

export type PaymentClientOptions = {
  url: string
  token: string
  fetch?: typeof fetch
  ttlMs?: number
  now?: () => number
  warn?: (message: string) => void
}

const MAX_CACHED_SETS = 5000

export function createPaymentClient(options: PaymentClientOptions) {
  const base = options.url.replace(/\/+$/, "")
  const doFetch = options.fetch ?? fetch
  const ttlMs = options.ttlMs ?? 60_000
  const now = options.now ?? Date.now
  const warn = options.warn ?? ((message: string) => console.warn(message))
  const cache = new Map<string, { grants: Grant[]; at: number }>()
  const inFlightEntitlements = new Map<string, Promise<Grant[]>>()
  let offersCache: { offers: Offers; at: number } | null = null
  let inFlightOffers: Promise<Offers> | null = null
  let failing = false

  async function call(path: string, init?: RequestInit): Promise<unknown> {
    let res: Response
    try {
      res = await doFetch(`${base}${path}`, {
        ...init,
        headers: {
          authorization: `Bearer ${options.token}`,
          accept: "application/json",
          ...(init?.body ? { "content-type": "application/json" } : {}),
        },
        signal: AbortSignal.timeout(
          path === "/v1/accounts/cancel-card" ? 15_000 : 5000
        ),
      })
    } catch {
      throw new PaymentServiceError("payment service unreachable")
    }
    const body = await readPaymentBody(res)
    if (!res.ok) {
      throw paymentServiceFailure(res, path, body)
    }
    if (!body.parsed) {
      throw new PaymentServiceError(
        `payment service answered ${res.status} on ${path.split("?")[0]}`,
        res.status
      )
    }
    return body.json
  }

  function post(path: string, body: unknown): Promise<unknown> {
    return call(path, { method: "POST", body: JSON.stringify(body) })
  }

  /**
   * Live grants for these references, cached per reference set. On a service
   * error the last known answer is served; with none, no grants (Free).
   * `fresh` skips the cache read, for the post-checkout poll.
   */
  async function entitlements(
    referenceIds: readonly string[],
    opts: { fresh?: boolean } = {}
  ): Promise<Grant[]> {
    const ids = [...new Set(referenceIds)].toSorted()
    if (ids.length === 0) return []
    const key = ids.join(",")
    const hit = cache.get(key)
    if (!opts.fresh) {
      if (hit && now() - hit.at < ttlMs) return hit.grants
      const pending = inFlightEntitlements.get(key)
      if (pending) return pending
    }
    const load = async (): Promise<Grant[]> => {
      try {
        const query = ids.map(encodeURIComponent).join(",")
        const grants = parseGrants(
          await call(`/v1/entitlements?reference_ids=${query}`)
        ).filter((grant) => ids.includes(grant.referenceId))
        failing = false
        if (inFlightEntitlements.get(key) !== run) return grants
        cache.delete(key)
        cache.set(key, { grants, at: now() })
        if (cache.size > MAX_CACHED_SETS) {
          const oldest = cache.keys().next().value
          if (oldest !== undefined) cache.delete(oldest)
        }
        return grants
      } catch (error) {
        if (!failing) {
          failing = true
          const status =
            error instanceof PaymentServiceError && error.status !== null
              ? String(error.status)
              : "unreachable"
          warn(
            `[kompyutah:billing] entitlements unavailable, serving ${hit ? "last known grants" : "Free"}: ${status}`
          )
        }
        return hit?.grants ?? []
      }
    }
    const run = load().finally(() => {
      if (inFlightEntitlements.get(key) === run) {
        inFlightEntitlements.delete(key)
      }
    })
    inFlightEntitlements.set(key, run)
    return run
  }

  async function offers(opts: { fresh?: boolean } = {}): Promise<Offers> {
    if (!opts.fresh) {
      if (offersCache && now() - offersCache.at < ttlMs) {
        return offersCache.offers
      }
      if (inFlightOffers) return inFlightOffers
    }
    const run = (async () => {
      try {
        const parsed = parseOffers(await call("/v1/offers"))
        offersCache = { offers: parsed, at: now() }
        return parsed
      } catch (error) {
        if (offersCache) {
          const status =
            error instanceof PaymentServiceError && error.status !== null
              ? String(error.status)
              : "unreachable"
          warn(
            `[kompyutah:billing] offers unavailable, serving last known offers: ${status}`
          )
          return offersCache.offers
        }
        throw error
      }
    })().finally(() => {
      if (inFlightOffers === run) {
        inFlightOffers = null
      }
    })
    inFlightOffers = run
    return run
  }

  return {
    entitlements,
    offers,
    async checkoutCard(body: CardCheckoutRequest): Promise<string> {
      return parseCheckoutUrl(await post("/v1/checkout/card", body))
    },
    async checkoutKomp(body: KompCheckoutRequest): Promise<KompQuote> {
      return parseKompQuote(await post("/v1/checkout/komp", body))
    },
    async createPortal(referenceId: string): Promise<string> {
      return parsePortalUrl(await post("/v1/billing/portal", { referenceId }))
    },
    async cancelCard(referenceId: string): Promise<void> {
      parseCancelCard(await post("/v1/accounts/cancel-card", { referenceId }))
    },
  }
}

export function parseCancelCard(body: unknown): void {
  const root = obj(body, "card cancel")
  if (root.cancelled !== true) bad("card cancel")
}

export type PaymentClient = ReturnType<typeof createPaymentClient>
