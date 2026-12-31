"use client"

import "@rainbow-me/rainbowkit/styles.css"

import {
  RainbowKitProvider,
  darkTheme,
  lightTheme,
  useConnectModal,
} from "@rainbow-me/rainbowkit"
import { Wallet } from "lucide-react"
import { useTheme } from "next-themes"
import { use, useReducer, useState } from "react"
import { isAddress, type Hash } from "viem"
import {
  WagmiProvider,
  useAccount,
  useBalance,
  useConfig,
  useDisconnect,
  useReadContract,
  type Config,
} from "wagmi"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { billingUiError, readApiError } from "@/lib/billing/api-error"
import {
  kompCanPay,
  kompPayBusy,
  kompPayIdle,
  kompPayReducer,
  kompReadiness,
  type KompPayState,
  type KompReadiness,
  type KompStep,
} from "@/lib/billing/komp-pay-state"
import {
  payWithKomp,
  walletErrorMessage,
  type KompQuote,
} from "@/lib/billing/komp-wallet"
import { erc20Abi } from "@/lib/billing/komppay-abi"
import {
  formatKomp,
  formatUsd,
  kompPriceCents,
  kompTotalWei,
} from "@/lib/billing/price"
import { createWalletConfig } from "@/lib/billing/wagmi-config"
import { api } from "@/lib/eden"
import type { BillingSummaryResponse } from "@/server/routes/billing"

import { KompCardHeader } from "./komp-card-header"

type KompOffer = Extract<
  NonNullable<BillingSummaryResponse["offers"]>["komp"],
  { enabled: true }
>

export type KompCheckoutProps = {
  komp: KompOffer
  cardCents: number
  busy: boolean
  onSent: (txHash: Hash, chainId: number) => void
}

const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1)

const STEP_LABEL: Record<KompStep["step"], string> = {
  connect: "Checking your wallet.",
  switch: "Switch your wallet to Robinhood Chain.",
  approve: "Approve $KOMP in your wallet.",
  "confirm-approval": "Waiting for the approval to confirm on Robinhood Chain.",
  subscribe: "Confirm the subscription in your wallet.",
}

const STEP_STAGES = [
  { id: "approving", label: "Approving" },
  { id: "paying", label: "Paying" },
  { id: "confirming", label: "Confirming" },
] as const

type StepStage = (typeof STEP_STAGES)[number]["id"]

function progress(
  state: KompPayState
): { id: string; stage: StepStage; label: string } | null {
  if (state.status === "quoting") {
    return { id: "quote", stage: "approving", label: "Getting a price quote." }
  }
  if (state.status === "working") {
    const stage: StepStage =
      state.step.step === "subscribe" ? "paying" : "approving"
    return { id: state.step.step, stage, label: STEP_LABEL[state.step.step] }
  }
  if (state.status === "sent") {
    return {
      id: "confirming",
      stage: "confirming",
      label: "Waiting for confirmation on Robinhood Chain.",
    }
  }
  return null
}

const paperTheme = lightTheme({
  accentColor: "#2b6ce6",
  accentColorForeground: "#ffffff",
  borderRadius: "medium",
})

const inkTheme = darkTheme({
  accentColor: "#5b94ff",
  accentColorForeground: "#ffffff",
  borderRadius: "medium",
})

let walletConfig: Promise<Config> | undefined

function loadWalletConfig(): Promise<Config> {
  walletConfig ??= createWalletConfig()
  return walletConfig
}

/** The $KOMP card with its own wallet providers, loaded only on billing. */
export function KompCheckout(props: KompCheckoutProps) {
  const config = use(loadWalletConfig())
  const { resolvedTheme } = useTheme()
  return (
    <WagmiProvider config={config}>
      <RainbowKitProvider
        theme={resolvedTheme === "dark" ? inkTheme : paperTheme}
        modalSize="compact"
        appInfo={{ appName: "Kompyutah" }}
      >
        <KompCard {...props} />
      </RainbowKitProvider>
    </WagmiProvider>
  )
}

function KompCard({ komp, cardCents, busy, onSent }: KompCheckoutProps) {
  const [months, setMonths] = useState(1)
  const [pay, dispatch] = useReducer(kompPayReducer, kompPayIdle)
  const config = useConfig()
  const account = useAccount()
  const { openConnectModal } = useConnectModal()
  const { disconnect } = useDisconnect()
  const token = isAddress(komp.token) ? komp.token : undefined
  const total = kompTotalWei(komp.pricePerMonth, months)
  const balance = useReadContract({
    chainId: komp.chainId,
    address: token,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: account.address ? [account.address] : undefined,
    query: { enabled: Boolean(token && account.address) },
  })
  const gas = useBalance({
    chainId: komp.chainId,
    address: account.address,
    query: { enabled: Boolean(account.address) },
  })
  const readiness = kompReadiness({
    address: account.address,
    balance: balance.data,
    balanceFailed: balance.isError,
    total,
    gas: gas.data?.value,
  })
  const working = kompPayBusy(pay)
  const step = pay.status === "sent" && !busy ? null : progress(pay)
  const connecting =
    account.status === "connecting" || account.status === "reconnecting"

  async function start() {
    if (working) return
    dispatch({ type: "start" })
    try {
      let res
      try {
        res = await api.billing.checkout.komp.post({ months })
      } catch (error) {
        throw billingUiError(error, "$KOMP checkout failed.")
      }
      if (res.error || !res.data) {
        throw new Error(readApiError(res.error, "$KOMP checkout failed."))
      }
      const quote = res.data as KompQuote
      const hash = await payWithKomp(config, quote, (next) => {
        dispatch({ type: "progress", step: next })
      })
      dispatch({ type: "sent", hash, chainId: quote.chainId })
      onSent(hash, quote.chainId)
    } catch (error) {
      dispatch({ type: "failed", message: walletErrorMessage(error) })
    } finally {
      void balance.refetch()
      void gas.refetch()
    }
  }

  return (
    <Card data-testid="komp-checkout">
      <KompCardHeader discountBps={komp.discountBps} />
      <CardContent className="flex flex-1 flex-col gap-4">
        <div className="flex flex-col gap-1">
          <div>
            <span className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatUsd(kompPriceCents(cardCents, komp.discountBps))}
            </span>
            <span className="ml-1 text-xs text-muted-foreground">/ month</span>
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
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border bg-muted/30 p-3">
          <Field className="w-36">
            <FieldLabel htmlFor="billing-komp-months">Months</FieldLabel>
            <Select
              value={String(months)}
              disabled={working}
              onValueChange={(value) => {
                if (!value) return
                setMonths(Number(value))
              }}
            >
              <SelectTrigger id="billing-komp-months" className="w-full">
                <SelectValue>
                  {months === 1 ? "1 month" : `${months} months`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="start">
                {MONTHS.map((count) => (
                  <SelectItem key={count} value={String(count)}>
                    {count === 1 ? "1 month" : `${count} months`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="flex flex-col items-end gap-0.5 text-right">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Quote
            </span>
            <p
              className="text-base font-semibold tabular-nums"
              data-testid="komp-total"
            >
              Total {formatKomp(total)} KOMP
            </p>
          </div>
        </div>
        {account.address ? (
          <WalletSummary
            address={account.address}
            connectorName={account.connector?.name ?? null}
            readiness={readiness}
            months={months}
            wrongChain={account.chainId !== komp.chainId}
            disabled={working}
            onDisconnect={() => {
              disconnect()
            }}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Connect a wallet to see your $KOMP balance before you pay.
          </p>
        )}
        {step && (
          <div
            role="status"
            data-testid="komp-pay-step"
            data-step={step.id}
            className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3 text-sm"
          >
            <div className="flex items-center gap-1.5">
              {STEP_STAGES.map((item, index) => {
                const activeIndex = STEP_STAGES.findIndex(
                  (s) => s.id === step.stage
                )
                const done = index < activeIndex
                const active = index === activeIndex
                return (
                  <div
                    key={item.id}
                    className={`flex flex-1 items-center justify-center rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "bg-primary/10 text-foreground ring-1 ring-primary/30"
                        : done
                          ? "bg-muted text-foreground"
                          : "text-muted-foreground"
                    }`}
                  >
                    {item.label}
                  </div>
                )
              })}
            </div>
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Spinner />
              {step.label}
            </p>
          </div>
        )}
        {pay.status === "failed" && (
          <Alert variant="destructive" data-testid="komp-pay-error">
            <AlertTitle>Payment did not complete</AlertTitle>
            <AlertDescription className="flex items-center justify-between gap-3">
              <span>{pay.message}</span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="btn-paper shrink-0"
                onClick={() => {
                  dispatch({ type: "reset" })
                }}
              >
                Dismiss
              </Button>
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
      <CardFooter>
        {account.address ? (
          <Button
            className="btn-aqua w-full"
            data-testid="komp-pay"
            aria-busy={working}
            disabled={busy || working || !kompCanPay(readiness)}
            onClick={() => {
              void start()
            }}
          >
            {working ? <Spinner /> : <Wallet />}
            Pay with $KOMP
          </Button>
        ) : (
          <Button
            className="btn-aqua w-full"
            data-testid="komp-connect"
            aria-busy={connecting}
            disabled={connecting || !openConnectModal}
            onClick={() => {
              openConnectModal?.()
            }}
          >
            {connecting ? <Spinner /> : <Wallet />}
            Connect wallet
          </Button>
        )}
      </CardFooter>
    </Card>
  )
}

function WalletSummary({
  address,
  connectorName,
  readiness,
  months,
  wrongChain,
  disabled,
  onDisconnect,
}: {
  address: string
  connectorName: string | null
  readiness: KompReadiness
  months: number
  wrongChain: boolean
  disabled: boolean
  onDisconnect: () => void
}) {
  return (
    <div
      className="flex flex-col gap-2 rounded-md border p-3 text-sm"
      data-testid="komp-wallet"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium" data-testid="komp-wallet-connector">
          {connectorName ?? "Wallet"}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="btn-paper"
          data-testid="komp-disconnect"
          disabled={disabled}
          onClick={onDisconnect}
        >
          Disconnect
        </Button>
      </div>
      <span
        className="font-mono text-xs break-all"
        data-testid="komp-wallet-address"
      >
        {address}
      </span>
      <span className="tabular-nums" data-testid="komp-wallet-balance">
        {readiness.status === "ready" || readiness.status === "short"
          ? `Balance ${formatKomp(readiness.balance, 4, "down")} KOMP`
          : readiness.status === "unknown"
            ? "Your $KOMP balance could not be read."
            : "Checking your $KOMP balance."}
      </span>
      {wrongChain && (
        <p className="text-muted-foreground" data-testid="komp-wrong-chain">
          Your wallet is on another network. Paying asks it to switch to
          Robinhood Chain.
        </p>
      )}
      {readiness.status === "short" && (
        <Alert variant="destructive" data-testid="komp-insufficient">
          <AlertTitle>Not enough $KOMP</AlertTitle>
          <AlertDescription>
            {`This wallet holds ${formatKomp(readiness.balance, 4, "down")} KOMP. ${
              months === 1 ? "1 month" : `${months} months`
            } costs ${formatKomp(readiness.total)} KOMP.`}
          </AlertDescription>
        </Alert>
      )}
      {(readiness.status === "ready" || readiness.status === "short") &&
        readiness.noGas && (
          <Alert variant="destructive" data-testid="komp-no-gas">
            <AlertTitle>No ETH for the network fee</AlertTitle>
            <AlertDescription>
              This wallet has no ETH on Robinhood Chain. Paying sends a
              transaction, and its network fee is paid in ETH. Add some ETH to
              this wallet on Robinhood Chain, then pay.
            </AlertDescription>
          </Alert>
        )}
    </div>
  )
}
