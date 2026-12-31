import { and, count, eq } from "drizzle-orm"
import { Elysia, t, type UnwrapModels } from "elysia"

import {
  liveGrants,
  paymentService,
  PaymentServiceError,
  type Grant,
  type Offers,
} from "@kompyutah/billing"
import { db } from "@kompyutah/db"
import { member } from "@kompyutah/db/schema"
import {
  resolveOrgEntitlement,
  resolveUserEntitlements,
} from "@kompyutah/desktop/server"
import { CHECKOUT_UNAVAILABLE } from "@/lib/billing/api-error"
import { portalFailureResponse } from "@/lib/billing/portal-failure"
import { noteBillingFailure } from "@/server/lib/observe"
import { requireAuth } from "@/server/lib/require-auth"
import { DesktopModels } from "@/server/routes/desktop/model"

import {
  CARD_EMAIL_REQUIRED,
  TEAM_CARD_CLOSED,
  cardCheckoutEmailReady,
  cardCheckoutRequest,
  resolveBillingScope,
  teamCardCheckoutClosed,
} from "./scope"

const Plan = t.Union([t.Literal("personal"), t.Literal("team")])
const Rail = t.Union([t.Literal("dodo"), t.Literal("komp")])
const Hex = t.String({ pattern: "^0x[0-9a-fA-F]+$" })

const OffersSchema = t.Object({
  card: t.Object({
    enabled: t.Boolean(),
    plans: t.Object({
      personal: t.Object({ priceCents: t.Number() }),
      team: t.Object({ priceCents: t.Number(), perSeat: t.Literal(true) }),
    }),
  }),
  komp: t.Union([
    t.Object({
      enabled: t.Literal(true),
      chainId: t.Number(),
      contract: Hex,
      token: Hex,
      discountBps: t.Number(),
      pricePerMonth: t.String(),
      plans: t.Array(t.Literal("personal")),
    }),
    t.Object({ enabled: t.Literal(false) }),
  ]),
})

const SummarySchema = t.Object({
  billingConfigured: t.Boolean(),
  scope: t.Union([t.Literal("user"), t.Literal("organization")]),
  plan: Plan,
  canManage: t.Boolean(),
  current: t.Union([
    t.Object({
      plan: Plan,
      rail: Rail,
      seats: t.Union([t.Number(), t.Null()]),
      endsAt: t.String(),
    }),
    t.Null(),
  ]),
  offers: t.Union([OffersSchema, t.Null()]),
  entitlement: DesktopModels.Entitlement,
  organization: t.Union([DesktopModels.OrgEntitlement, t.Null()]),
  cardEmailReady: t.Boolean(),
})

export type BillingSummaryResponse = UnwrapModels<{
  Summary: typeof SummarySchema
}>["Summary"]
export type BillingOffers = Offers

const ErrorResponse = DesktopModels.ErrorResponse

async function memberRole(
  userId: string,
  organizationId: string | null | undefined
): Promise<string | null> {
  if (!organizationId) return null
  const [row] = await db
    .select({ role: member.role })
    .from(member)
    .where(
      and(eq(member.organizationId, organizationId), eq(member.userId, userId))
    )
    .limit(1)
  return row?.role ?? null
}

async function scopeFor(userId: string, organizationId?: string) {
  return resolveBillingScope(
    userId,
    organizationId,
    await memberRole(userId, organizationId)
  )
}

async function readOffers(): Promise<Offers | null> {
  const service = paymentService()
  if (!service) return null
  try {
    return await service.offers()
  } catch (error) {
    const status =
      error instanceof PaymentServiceError && error.status !== null
        ? String(error.status)
        : "unreachable"
    console.warn(`[kompyutah:billing] offers unavailable: ${status}`)
    noteBillingFailure(`offers unavailable: ${status}`)
    return null
  }
}

function paymentStatus(error: unknown): string {
  if (error instanceof PaymentServiceError && error.status !== null) {
    return String(error.status)
  }
  return "unreachable"
}

function serviceFailure(error: unknown) {
  const status = error instanceof PaymentServiceError ? error.status : null
  const code = error instanceof PaymentServiceError ? error.code : null
  if (status === 409 || code === "CHECKOUT_CLOSED") {
    return {
      status: 409,
      body: {
        code: "CHECKOUT_CLOSED",
        message:
          "Checkout is closed while paid access or a card subscription is still open.",
      },
    } as const
  }
  if (status === 403 || code === "TEAM_CLOSED") {
    return {
      status: 403,
      body: {
        code: "TEAM_CLOSED",
        message: "Team card checkout is closed.",
      },
    } as const
  }
  const logged = paymentStatus(error)
  console.warn(`[kompyutah:billing] checkout failed: ${logged}`)
  noteBillingFailure(`checkout failed: ${logged}`)
  return status === 503 || code === "RAIL_DISABLED"
    ? ({
        status: 503,
        body: {
          code: "RAIL_DISABLED",
          message: "This payment option is unavailable right now.",
        },
      } as const)
    : ({
        status: 502,
        body: {
          code: "PAYMENT_SERVICE_ERROR",
          message: CHECKOUT_UNAVAILABLE,
        },
      } as const)
}

const checkoutClosed = {
  code: "CHECKOUT_CLOSED",
  message:
    "Checkout is closed while paid access or a card subscription is still open.",
}

async function paidAccessOpen(referenceId: string): Promise<boolean> {
  const grants = await liveGrants([referenceId], { fresh: true })
  return grants.length > 0
}

const notConfigured = {
  code: "BILLING_NOT_CONFIGURED",
  message: "Billing is not configured on this server.",
}
const forbidden = {
  code: "BILLING_FORBIDDEN",
  message: "Only an owner or admin can manage this organization's plan.",
}

export const billingRoutes = new Elysia({ prefix: "/billing" })
  .use(requireAuth)
  .get(
    "/summary",
    {
      auth: true,
      query: t.Object({
        organizationId: t.Optional(t.String()),
        fresh: t.Optional(t.Literal("1")),
      }),
      response: {
        200: SummarySchema,
        401: ErrorResponse,
        403: ErrorResponse,
      },
    },
    async ({ user, session, query, status }) => {
      const scope = await scopeFor(user.id, query.organizationId)
      if (!scope.ok) return status(403, forbidden)
      const fresh = query.fresh === "1"
      let resolvedGrants: Grant[] = []
      const [offers, entitlement, orgMemberCount] = await Promise.all([
        readOffers(),
        resolveUserEntitlements(
          user.id,
          query.organizationId ?? session.activeOrganizationId,
          {
            fresh,
            onGrants: (grants) => {
              resolvedGrants = grants
            },
          }
        ),
        scope.kind === "organization"
          ? db
              .select({ total: count() })
              .from(member)
              .where(eq(member.organizationId, scope.referenceId))
              .then((rows) => Number(rows[0]?.total ?? 0))
          : Promise.resolve(0),
      ])
      const scopeGrants = resolvedGrants.filter(
        (grant) => grant.referenceId === scope.referenceId
      )
      const current = scopeGrants.find((grant) => grant.plan === scope.plan)
      const organization =
        scope.kind === "organization"
          ? await resolveOrgEntitlement(scope.referenceId, {
              fresh,
              grants: fresh ? undefined : scopeGrants,
              memberCount: orgMemberCount,
            })
          : null
      return {
        billingConfigured: paymentService() !== null,
        scope: scope.kind,
        plan: scope.plan,
        canManage: scope.canManage,
        current: current
          ? {
              plan: current.plan,
              rail: current.rail,
              seats: current.seats,
              endsAt: current.endsAt,
            }
          : null,
        offers,
        entitlement,
        organization,
        cardEmailReady: cardCheckoutEmailReady(user),
      }
    }
  )
  .post(
    "/checkout/card",
    {
      auth: true,
      body: t.Object({
        organizationId: t.Optional(t.String()),
        seats: t.Optional(t.Integer({ minimum: 1 })),
      }),
      response: {
        200: t.Object({ checkoutUrl: t.String() }),
        401: ErrorResponse,
        403: ErrorResponse,
        409: ErrorResponse,
        502: ErrorResponse,
        503: ErrorResponse,
      },
    },
    async ({ user, body, status }) => {
      const service = paymentService()
      if (!service) return status(503, notConfigured)
      const scope = await scopeFor(user.id, body.organizationId)
      if (!scope.ok || !scope.canManage) return status(403, forbidden)
      if (teamCardCheckoutClosed(scope)) return status(403, TEAM_CARD_CLOSED)
      if (!cardCheckoutEmailReady(user)) return status(403, CARD_EMAIL_REQUIRED)
      if (await paidAccessOpen(scope.referenceId)) {
        return status(409, checkoutClosed)
      }
      try {
        const checkoutUrl = await service.checkoutCard(
          cardCheckoutRequest(user, scope)
        )
        return { checkoutUrl }
      } catch (error) {
        const failure = serviceFailure(error)
        return status(failure.status, failure.body)
      }
    }
  )
  .post(
    "/checkout/komp",
    {
      auth: true,
      body: t.Object({
        months: t.Integer({ minimum: 1, maximum: 12 }),
      }),
      response: {
        200: t.Object({
          chainId: t.Number(),
          contract: Hex,
          token: Hex,
          accountId: Hex,
          months: t.Number(),
          pricePerMonth: t.String(),
          totalAmount: t.String(),
        }),
        401: ErrorResponse,
        403: ErrorResponse,
        409: ErrorResponse,
        502: ErrorResponse,
        503: ErrorResponse,
      },
    },
    async ({ user, body, status }) => {
      const service = paymentService()
      if (!service) return status(503, notConfigured)
      if (await paidAccessOpen(user.id)) {
        return status(409, checkoutClosed)
      }
      try {
        return await service.checkoutKomp({
          referenceId: user.id,
          plan: "personal",
          months: body.months,
        })
      } catch (error) {
        const failure = serviceFailure(error)
        return status(failure.status, failure.body)
      }
    }
  )
  .post(
    "/portal",
    {
      auth: true,
      response: {
        200: t.Object({ portalUrl: t.String() }),
        401: ErrorResponse,
        404: ErrorResponse,
        502: ErrorResponse,
        503: ErrorResponse,
      },
    },
    async ({ user, status }) => {
      const service = paymentService()
      if (!service) return status(503, notConfigured)
      try {
        const portalUrl = await service.createPortal(user.id)
        return { portalUrl }
      } catch (error) {
        const failure = portalFailureResponse(error)
        if (failure.status === 502) {
          console.warn(
            `[kompyutah:billing] portal failed: ${failure.logStatus}`
          )
          noteBillingFailure(`portal failed: ${failure.logStatus}`)
        }
        return status(failure.status, failure.body)
      }
    }
  )
