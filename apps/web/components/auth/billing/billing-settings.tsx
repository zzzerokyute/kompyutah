"use client"

import { useMutation, useQuery } from "@tanstack/react-query"
import { CreditCard, ExternalLink, Wallet } from "lucide-react"
import { useEffect, useState } from "react"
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
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import {
  kompTxUrl,
  payWithKomp,
  walletErrorMessage,
  type KompQuote,
  type KompStep,
} from "@/lib/billing/komp-wallet"
import {
  PENDING_MAX_MS,
  clearPending,
  readPending,
  savePending,
  type PendingCheckout,
} from "@/lib/billing/pending"
import {
  formatDiscount,
  formatKomp,
  formatUsd,
  kompPriceCents,
  kompTotalWei,
} from "@/lib/billing/price"
import { api } from "@/lib/eden"
import type { BillingSummaryResponse } from "@/server/routes/billing"

type Summary = BillingSummaryResponse
type Offers = NonNullable<Summary["offers"]>

const POLL_MS = 4000
const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1)

const KOMP_STEP: Record<KompStep, string> = {
  connect: "Connect your wallet.",
  switch: "Switch your wallet to Robinhood Chain.",
  approve: "Approve $KOMP in your wallet, then wait for it to confirm.",
  subscribe: "Confirm the subscription in your wallet.",
}

function readError(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "value" in error) {
    const value = error.value
    if (
      value &&
      typeof value === "object" &&
      "message" in value &&
      typeof value.message === "string"
    ) {
      return value.message
    }
  }
  return fallback
}

async function fetchSummary(
  organizationId: string | undefined,
  fresh: boolean
): Promise<Summary> {
  const res = await api.billing.summary.get({
    query: {
      ...(organizationId ? { organizationId } : {}),
      ...(fresh ? { fresh: "1" as const } : {}),
    },
  })
  if (res.error || !res.data) {
    throw new Error(readError(res.error, "Billing could not be loaded."))
  }
  // Eden types this route's data as {}; the response schema is SummarySchema.
  return res.data as Summary
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    new Date(iso)
  )
}

function CurrentPlan({ summary }: { summary: Summary }) {
  const current = summary.current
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
            <CardDescription>
              {current
                ? `${planName}, paid through ${formatDate(current.endsAt)}.`
                : "Free."}
            </CardDescription>
          </div>
          {current && (
            <Badge variant="secondary">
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
    <Alert>
      <Spinner />
      <AlertTitle>Waiting for your payment to confirm</AlertTitle>
      <AlertDescription className="flex flex-col gap-2">
        {pending.txHash ? (
          <>
            <span>
              Waiting for confirmations on Robinhood Chain. Your plan starts
              when the payment service sees the transaction.
            </span>
            <span className="font-mono text-xs break-all">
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
          <Button variant="ghost" size="sm" onClick={onStop}>
            Stop waiting
          </Button>
        </span>
      </AlertDescription>
    </Alert>
  )
}

function PayWithCard({
  organizationId,
  summary,
  offers,
  busy,
  onPaid,
}: {
  organizationId: string | undefined
  summary: Summary
  offers: Offers
  busy: boolean
  onPaid: () => void
}) {
  const isTeam = summary.plan === "team"
  const memberCount = summary.organization?.memberCount ?? 1
  const [seats, setSeats] = useState(Math.max(1, memberCount))
  const priceCents = isTeam
    ? offers.card.plans.team.priceCents
    : offers.card.plans.personal.priceCents
  const enabled = offers.card.enabled

  const checkout = useMutation({
    mutationFn: async () => {
      const res = await api.billing.checkout.card.post({
        ...(organizationId ? { organizationId } : {}),
        ...(isTeam ? { seats } : {}),
      })
      if (res.error || !res.data) {
        throw new Error(readError(res.error, "Card checkout failed."))
      }
      return (res.data as { checkoutUrl: string }).checkoutUrl
    },
    onSuccess: (checkoutUrl) => {
      onPaid()
      window.location.assign(checkoutUrl)
    },
  })

  return (
    <Card className={enabled ? undefined : "opacity-70"}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="size-4 text-muted-foreground" />
          Pay with Card
        </CardTitle>
        <CardDescription>
          {isTeam ? "Team" : "Personal"}, billed monthly.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <div>
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {formatUsd(priceCents)}
          </span>
          <span className="ml-1 text-xs text-muted-foreground">
            {isTeam ? "per seat / month" : "/ month"}
          </span>
        </div>
        {isTeam && (
          <Field className="max-w-40">
            <FieldLabel htmlFor="billing-seats">Seats</FieldLabel>
            <Input
              id="billing-seats"
              type="number"
              min={memberCount}
              max={100}
              value={seats}
              onChange={(event) => {
                setSeats(
                  Math.max(memberCount, event.target.valueAsNumber || 1)
                )
              }}
            />
          </Field>
        )}
        {!enabled && (
          <p className="text-sm text-muted-foreground">
            Card payments are unavailable right now.
          </p>
        )}
        {checkout.error && (
          <p className="text-sm text-destructive">{checkout.error.message}</p>
        )}
      </CardContent>
      <CardFooter>
        <Button
          className="w-full"
          disabled={!enabled || busy || checkout.isPending}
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
  const [months, setMonths] = useState(1)
  const [step, setStep] = useState<KompStep | null>(null)
  const forPersonal = summary.plan === "personal"
  const komp =
    offers.komp.enabled && offers.komp.plans.includes("personal")
      ? offers.komp
      : null
  const cardCents = offers.card.plans.personal.priceCents

  const pay = useMutation({
    mutationFn: async () => {
      const res = await api.billing.checkout.komp.post({ months })
      if (res.error || !res.data) {
        throw new Error(readError(res.error, "$KOMP checkout failed."))
      }
      const quote = res.data as KompQuote
      try {
        const hash = await payWithKomp(quote, setStep)
        return { hash, chainId: quote.chainId }
      } catch (error) {
        throw new Error(walletErrorMessage(error))
      } finally {
        setStep(null)
      }
    },
    onSuccess: ({ hash, chainId }) => {
      onSent(hash, chainId)
    },
  })

  return (
    <Card className={forPersonal && komp ? undefined : "opacity-70"}>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2">
              <Wallet className="size-4 text-muted-foreground" />
              Pay with $KOMP
            </CardTitle>
            <CardDescription>
              Personal, paid ahead from your wallet on Robinhood Chain.
            </CardDescription>
          </div>
          {forPersonal && komp && komp.discountBps > 0 && (
            <Badge>{formatDiscount(komp.discountBps)}</Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {!forPersonal ? (
          <p className="text-sm text-muted-foreground">
            $KOMP pays for Personal only. Team is paid by card.
          </p>
        ) : !komp ? (
          <p className="text-sm text-muted-foreground">
            $KOMP payments are unavailable right now.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <div>
                <span className="text-2xl font-semibold tracking-tight tabular-nums">
                  {formatUsd(kompPriceCents(cardCents, komp.discountBps))}
                </span>
                <span className="ml-1 text-xs text-muted-foreground">
                  / month
                </span>
                {komp.discountBps > 0 && (
                  <span className="ml-2 text-xs text-muted-foreground line-through tabular-nums">
                    {formatUsd(cardCents)}
                  </span>
                )}
              </div>
              <span className="text-sm text-muted-foreground tabular-nums">
                {formatKomp(komp.pricePerMonth)} KOMP per month
              </span>
            </div>
            <Field className="max-w-48">
              <FieldLabel htmlFor="billing-komp-months">Months</FieldLabel>
              <NativeSelect
                id="billing-komp-months"
                value={String(months)}
                disabled={pay.isPending}
                onChange={(event) => {
                  setMonths(Number(event.target.value))
                }}
              >
                {MONTHS.map((count) => (
                  <NativeSelectOption key={count} value={String(count)}>
                    {count === 1 ? "1 month" : `${count} months`}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <p className="text-sm tabular-nums">
              Total {formatKomp(kompTotalWei(komp.pricePerMonth, months))} KOMP
            </p>
          </>
        )}
        {step && (
          <p className="flex items-center gap-2 text-sm">
            <Spinner />
            {KOMP_STEP[step]}
          </p>
        )}
        {pay.error && (
          <p className="text-sm text-destructive">{pay.error.message}</p>
        )}
      </CardContent>
      <CardFooter>
        <Button
          className="w-full"
          variant="outline"
          disabled={!forPersonal || !komp || busy || pay.isPending}
          onClick={() => {
            pay.mutate()
          }}
        >
          {pay.isPending ? <Spinner /> : <Wallet />}
          Pay with $KOMP
        </Button>
      </CardFooter>
    </Card>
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
  return (
    <section
      className="flex flex-col gap-3"
      aria-labelledby="billing-pay-heading"
    >
      <h3 id="billing-pay-heading" className="text-sm font-semibold">
        {summary.current ? "Extend your plan" : "Upgrade"}
      </h3>
      <div className="grid gap-3 md:grid-cols-2">
        <PayWithCard
          organizationId={organizationId}
          summary={summary}
          offers={summary.offers}
          busy={busy}
          onPaid={() => {
            onStart({ rail: "card" })
          }}
        />
        <PayWithKomp
          summary={summary}
          offers={summary.offers}
          busy={busy}
          onSent={(txHash, chainId) => {
            onStart({ rail: "komp", txHash, chainId })
          }}
        />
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
  const [pending, setPending] = useState<PendingCheckout | null>(null)

  useEffect(() => {
    setPending(readPending(scope))
  }, [scope])

  const polling = pending !== null
  const summary = useQuery({
    queryKey: ["billing-summary", scope],
    queryFn: () => fetchSummary(organizationId, polling),
    refetchInterval: polling ? POLL_MS : false,
  })

  useEffect(() => {
    if (!pending || !summary.data) return
    const endsAt = summary.data.current?.endsAt ?? null
    if (endsAt !== null && endsAt !== pending.endsAtBefore) {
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
      endsAtBefore: summary.data?.current?.endsAt ?? null,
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
