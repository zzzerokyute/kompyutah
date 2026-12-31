"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CreditCard, ExternalLink } from "lucide-react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import {
  billingUiError,
  PORTAL_OPEN_FAILED,
  readApiError,
} from "@/lib/billing/api-error"
import {
  billingSummaryNeedsFresh,
  cancelNotice,
} from "@/lib/billing/cancel-notice"
import { checkoutRails, kompPaysPersonal } from "@/lib/billing/checkout-rails"
import { kompTxUrl } from "@/lib/billing/chains"
import {
  PENDING_MAX_MS,
  clearPending,
  planEnd,
  planEndMoved,
  readPending,
  savePending,
  type PendingCheckout,
} from "@/lib/billing/pending"
import {
  consumePortalReturn,
  markPortalReturn,
} from "@/lib/billing/portal-return"
import { formatUsd } from "@/lib/billing/price"
import { api } from "@/lib/eden"
import type { BillingSummaryResponse } from "@/server/routes/billing"

import { KompCardHeader } from "./komp-card-header"

type Summary = BillingSummaryResponse
type Offers = NonNullable<Summary["offers"]>

const POLL_MS = 4000

const KompCheckout = dynamic(
  () => import("./komp-pay").then((mod) => mod.KompCheckout),
  {
    ssr: false,
    loading: () => (
      <Card data-testid="komp-checkout">
        <KompCardHeader discountBps={null} />
        <CardContent className="flex min-h-44 flex-1 items-center justify-center">
          <Spinner />
          <span className="sr-only">Loading wallet</span>
        </CardContent>
        <CardFooter>
          <div
            className="h-9 w-full rounded-full bg-muted/50"
            aria-hidden="true"
          />
        </CardFooter>
      </Card>
    ),
  }
)

async function fetchSummary(
  organizationId: string | undefined,
  fresh: boolean
): Promise<Summary> {
  try {
    const res = await api.billing.summary.get({
      query: {
        ...(organizationId ? { organizationId } : {}),
        ...(fresh ? { fresh: "1" as const } : {}),
      },
    })
    if (res.error || !res.data) {
      throw new Error(readApiError(res.error, "Billing could not be loaded."))
    }
    // Eden types this route's data as {}; the response schema is SummarySchema.
    return res.data as Summary
  } catch (error) {
    throw billingUiError(error, "Billing could not be loaded.")
  }
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    new Date(iso)
  )
}

function CurrentPlan({ summary }: { summary: Summary }) {
  const current = summary.current
  const notice = cancelNotice(current)
  const planName = current
    ? current.plan === "team"
      ? "Team"
      : "Personal"
    : "Free"
  const usage =
    summary.scope === "organization" && summary.organization
      ? [
          {
            id: "seats",
            label: "Team seats",
            used: summary.organization.memberCount,
            limit: summary.organization.seatsLimit,
          },
        ]
      : [
          {
            id: "mcp",
            label: "MCP tool calls today",
            used: summary.entitlement.usage.mcpCallsToday,
            limit: summary.entitlement.limits.dailyMcpCallsLimit,
          },
          {
            id: "snapshots",
            label: "Desktop snapshots",
            used: summary.entitlement.usage.snapshotCount,
            limit: summary.entitlement.limits.maxSnapshots,
          },
        ]

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <CardTitle>Current plan</CardTitle>
            <CardDescription data-testid="billing-current-plan">
              {current
                ? `${planName}, paid through ${formatDate(current.endsAt)}.`
                : "Free."}
            </CardDescription>
            {notice ? (
              <CardDescription data-testid="billing-cancel-notice">
                {notice}
              </CardDescription>
            ) : null}
          </div>
          {current && (
            <Badge variant="secondary" data-testid="billing-current-rail">
              {current.rail === "komp" ? "$KOMP" : "Card"}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {usage.map((row) => (
          <div key={row.id} className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="font-medium">{row.label}</span>
              <span className="text-muted-foreground tabular-nums">
                {row.limit === null
                  ? `${row.used} · unlimited`
                  : `${row.used} / ${row.limit}`}
              </span>
            </div>
            <Progress
              value={
                row.limit ? Math.min(100, (row.used / row.limit) * 100) : 0
              }
              aria-label={row.label}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function Waiting({
  pending,
  onStop,
}: {
  pending: PendingCheckout
  onStop: () => void
}) {
  const txUrl =
    pending.txHash && pending.chainId
      ? kompTxUrl(pending.chainId, pending.txHash)
      : null
  return (
    <Alert data-testid="billing-waiting">
      <Spinner />
      <AlertTitle>Waiting for your payment to confirm</AlertTitle>
      <AlertDescription className="flex flex-col gap-2">
        {pending.txHash ? (
          <>
            <span>
              Waiting for confirmations on Robinhood Chain. Your plan starts
              when the payment service sees the transaction.
            </span>
            <span
              className="font-mono text-xs break-all"
              data-testid="billing-waiting-tx"
            >
              {txUrl ? (
                <a
                  href={txUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline underline-offset-4"
                >
                  {pending.txHash}
                  <ExternalLink className="size-3" />
                </a>
              ) : (
                pending.txHash
              )}
            </span>
          </>
        ) : (
          <span>This page updates when the card payment lands.</span>
        )}
        <span>
          <Button
            variant="ghost"
            size="sm"
            className="btn-paper"
            onClick={onStop}
          >
            Stop waiting
          </Button>
        </span>
      </AlertDescription>
    </Alert>
  )
}

function PayWithCard({
  organizationId,
  offers,
  busy,
  onPaid,
}: {
  organizationId: string | undefined
  offers: Offers
  busy: boolean
  onPaid: () => void
}) {
  const priceCents = offers.card.plans.personal.priceCents
  const checkout = useMutation({
    mutationFn: async () => {
      try {
        const res = await api.billing.checkout.card.post({
          ...(organizationId ? { organizationId } : {}),
        })
        if (res.error || !res.data) {
          throw new Error(readApiError(res.error, "Card checkout failed."))
        }
        return (res.data as { checkoutUrl: string }).checkoutUrl
      } catch (error) {
        throw billingUiError(error, "Card checkout failed.")
      }
    },
    onSuccess: (checkoutUrl) => {
      onPaid()
      window.location.assign(checkoutUrl)
    },
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="size-4 text-muted-foreground" />
          Pay with Card
        </CardTitle>
        <CardDescription>Personal, billed monthly. Tax is added at checkout.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <div>
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {formatUsd(priceCents)}
          </span>
          <span className="ml-1 text-xs text-muted-foreground">/ month</span>
        </div>
        {checkout.error && (
          <p className="text-sm text-destructive">{checkout.error.message}</p>
        )}
      </CardContent>
      <CardFooter>
        <Button
          className="btn-aqua w-full"
          disabled={busy || checkout.isPending}
          onClick={() => {
            checkout.mutate()
          }}
        >
          {checkout.isPending ? <Spinner /> : <CreditCard />}
          Pay with Card
        </Button>
      </CardFooter>
    </Card>
  )
}

function PayWithKomp({
  summary,
  offers,
  busy,
  onSent,
}: {
  summary: Summary
  offers: Offers
  busy: boolean
  onSent: (txHash: `0x${string}`, chainId: number) => void
}) {
  const komp = kompPaysPersonal(offers.komp) ? offers.komp : null
  if (summary.plan === "personal" && komp) {
    return (
      <KompCheckout
        komp={komp}
        cardCents={offers.card.plans.personal.priceCents}
        busy={busy}
        onSent={onSent}
      />
    )
  }
  return (
    <Card className="opacity-70">
      <KompCardHeader discountBps={null} />
      <CardContent className="flex flex-1 flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          {summary.plan === "personal"
            ? "$KOMP payments are unavailable right now."
            : "$KOMP pays for Personal only. Team plans are coming later."}
        </p>
      </CardContent>
    </Card>
  )
}

function CardEmailRequired() {
  return (
    <Alert data-testid="billing-card-email-required">
      <AlertTitle>Add a real email before paying by card</AlertTitle>
      <AlertDescription>
        Card checkout needs a verified email that can receive receipts. Add and
        verify one in{" "}
        <Link href="/settings/account" className="underline underline-offset-4">
          account settings
        </Link>
        .
      </AlertDescription>
    </Alert>
  )
}

function TeamComingSoon() {
  return (
    <Alert data-testid="billing-team-coming-soon">
      <AlertTitle>Team plans are coming soon</AlertTitle>
      <AlertDescription>
        Team plans are coming later. Personal is available now.
      </AlertDescription>
    </Alert>
  )
}

function CardPortal() {
  const portal = useMutation({
    mutationFn: async () => {
      try {
        const res = await api.billing.portal.post()
        if (res.error || !res.data) {
          throw new Error(readApiError(res.error, PORTAL_OPEN_FAILED))
        }
        const portalUrl = (res.data as { portalUrl?: unknown }).portalUrl
        if (typeof portalUrl !== "string" || portalUrl === "") {
          throw new Error(PORTAL_OPEN_FAILED)
        }
        return portalUrl
      } catch (error) {
        throw billingUiError(error, PORTAL_OPEN_FAILED)
      }
    },
    onSuccess: (portalUrl) => {
      markPortalReturn()
      window.location.assign(portalUrl)
    },
  })
  return (
    <Card data-testid="billing-card-portal">
      <CardHeader>
        <CardTitle>Card billing</CardTitle>
        <CardDescription>
          Cancel at the end of the period you already paid for, or update the
          card on file. Access lasts until that period ends. Cancellation does
          not refund unused time.
        </CardDescription>
      </CardHeader>
      <CardFooter className="flex flex-col items-stretch gap-2">
        {portal.error && (
          <p className="text-sm text-destructive">{portal.error.message}</p>
        )}
        <Button
          className="btn-paper w-full"
          disabled={portal.isPending}
          onClick={() => {
            portal.mutate()
          }}
        >
          {portal.isPending ? <Spinner /> : <ExternalLink />}
          Manage card billing
        </Button>
      </CardFooter>
    </Card>
  )
}

function CheckoutClosed({ summary }: { summary: Summary }) {
  const current = summary.current
  const until = current ? formatDate(current.endsAt) : null
  const notice = cancelNotice(current)
  return (
    <Alert data-testid="billing-checkout-closed">
      <AlertTitle>Checkout is closed</AlertTitle>
      <AlertDescription>
        {notice ? (
          <span data-testid="billing-cancel-notice-closed">{notice}</span>
        ) : null}
        {current?.rail === "komp"
          ? `Wait until your $KOMP access ends${until ? ` on ${until}` : ""} before paying by card or starting another $KOMP payment.`
          : `Checkout stays closed while this card plan is active${until ? ` through ${until}` : ""}. Cancel from billing settings. Access lasts until the end of the period you already paid for. To pay with $KOMP, cancel the card subscription and wait until card access ends.`}
      </AlertDescription>
    </Alert>
  )
}

function Checkout({
  organizationId,
  summary,
  busy,
  onStart,
}: {
  organizationId: string | undefined
  summary: Summary
  busy: boolean
  onStart: (next: Pick<PendingCheckout, "rail" | "txHash" | "chainId">) => void
}) {
  if (!summary.billingConfigured) {
    return (
      <Alert>
        <AlertTitle>Billing is not set up on this server</AlertTitle>
        <AlertDescription>
          Paid plans are not available here. Everyone is on the Free plan.
        </AlertDescription>
      </Alert>
    )
  }
  if (!summary.canManage) {
    return (
      <Alert>
        <AlertTitle>Ask an owner or admin</AlertTitle>
        <AlertDescription>
          Only an owner or admin can change this organization&apos;s plan.
        </AlertDescription>
      </Alert>
    )
  }
  if (!summary.offers) {
    return (
      <Alert>
        <AlertTitle>Checkout is unavailable right now</AlertTitle>
        <AlertDescription>Try again in a minute.</AlertDescription>
      </Alert>
    )
  }
  if (summary.current) {
    return <CheckoutClosed summary={summary} />
  }
  const rails = checkoutRails({
    plan: summary.plan,
    cardEnabled: summary.offers.card.enabled,
    kompEnabled: summary.offers.komp.enabled,
    kompPaysPersonal: kompPaysPersonal(summary.offers.komp),
  })
  return (
    <section
      className="flex flex-col gap-3"
      aria-labelledby="billing-pay-heading"
    >
      <h3 id="billing-pay-heading" className="text-sm font-semibold">
        Upgrade
      </h3>
      <div
        className={
          rails.columns === 2 ? "grid gap-3 md:grid-cols-2" : "grid gap-3"
        }
        data-testid="billing-checkout-rails"
        data-columns={rails.columns}
      >
        {rails.showCard && !summary.cardEmailReady ? (
          <CardEmailRequired />
        ) : null}
        {rails.showCard && summary.cardEmailReady ? (
          <PayWithCard
            organizationId={organizationId}
            offers={summary.offers}
            busy={busy}
            onPaid={() => {
              onStart({ rail: "card" })
            }}
          />
        ) : null}
        {rails.showKomp ? (
          <PayWithKomp
            summary={summary}
            offers={summary.offers}
            busy={busy}
            onSent={(txHash, chainId) => {
              onStart({ rail: "komp", txHash, chainId })
            }}
          />
        ) : null}
        {rails.showTeamComingSoon ? <TeamComingSoon /> : null}
      </div>
    </section>
  )
}

export function BillingSettings({
  organizationId,
}: {
  organizationId?: string
}) {
  const scope = organizationId ? `organization:${organizationId}` : "user"
  const queryClient = useQueryClient()
  const [pending, setPending] = useState<PendingCheckout | null>(null)
  const freshRef = useRef(false)
  const portalReturnRef = useRef<boolean | null>(null)

  useEffect(() => {
    setPending(readPending(scope))
  }, [scope])

  const polling = pending !== null
  const summary = useQuery({
    queryKey: ["billing-summary", scope],
    queryFn: () => {
      if (portalReturnRef.current === null) {
        portalReturnRef.current = consumePortalReturn()
      }
      const fresh = billingSummaryNeedsFresh({
        polling: freshRef.current || polling,
        returnedFromPortal: portalReturnRef.current,
        search: typeof window === "undefined" ? "" : window.location.search,
      })
      freshRef.current = false
      portalReturnRef.current = false
      return fetchSummary(organizationId, fresh)
    },
    refetchInterval: polling ? POLL_MS : false,
    refetchOnWindowFocus: true,
  })

  useEffect(() => {
    const refresh = () => {
      freshRef.current = true
      void queryClient.invalidateQueries({ queryKey: ["billing-summary", scope] })
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh()
    }
    window.addEventListener("focus", refresh)
    window.addEventListener("pageshow", refresh)
    document.addEventListener("visibilitychange", onVisible)
    if (
      billingSummaryNeedsFresh({
        polling: false,
        returnedFromPortal: false,
        search: window.location.search,
      })
    ) {
      refresh()
    }
    return () => {
      window.removeEventListener("focus", refresh)
      window.removeEventListener("pageshow", refresh)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [queryClient, scope])

  useEffect(() => {
    if (!pending || !summary.data) return
    if (planEndMoved(summary.data.current?.endsAt, pending.endsAtBefore)) {
      clearPending()
      setPending(null)
      toast.success("Payment received. Your plan is active.")
    } else if (Date.now() - pending.startedAt > PENDING_MAX_MS) {
      clearPending()
      setPending(null)
      toast.info("No payment has landed yet. It shows here once it confirms.")
    }
  }, [pending, summary.data])

  const start = (next: Pick<PendingCheckout, "rail" | "txHash" | "chainId">) => {
    const value: PendingCheckout = {
      ...next,
      scope,
      startedAt: Date.now(),
      endsAtBefore: planEnd(summary.data?.current?.endsAt),
    }
    savePending(value)
    setPending(value)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">Billing</h2>
        <p className="text-sm text-muted-foreground">
          {organizationId
            ? "The Team plan for this organization."
            : "Your Personal plan."}
        </p>
      </div>

      {summary.isPending ? (
        <div className="flex min-h-40 items-center justify-center">
          <Spinner />
          <span className="sr-only">Loading billing</span>
        </div>
      ) : summary.error ? (
        <Alert variant="destructive">
          <AlertTitle>Billing could not be loaded</AlertTitle>
          <AlertDescription>{summary.error.message}</AlertDescription>
        </Alert>
      ) : (
        <>
          {pending && (
            <Waiting
              pending={pending}
              onStop={() => {
                clearPending()
                setPending(null)
              }}
            />
          )}
          <CurrentPlan summary={summary.data} />
          {!organizationId && summary.data.billingConfigured ? (
            <CardPortal />
          ) : null}
          <Checkout
            organizationId={organizationId}
            summary={summary.data}
            busy={pending !== null}
            onStart={start}
          />
        </>
      )}
    </div>
  )
}

export function UserBillingSettings() {
  return <BillingSettings />
}

export function OrganizationBillingSettings({
  organizationId,
}: {
  organizationId: string
  organizationSlug: string
}) {
  if (!organizationId) return null
  return <BillingSettings organizationId={organizationId} />
}
