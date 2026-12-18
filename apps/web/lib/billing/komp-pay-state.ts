import type { Hash } from "viem"

/** Where payWithKomp is, reported as it moves. */
export type KompStep =
  | { step: "connect" }
  | { step: "switch" }
  | { step: "approve" }
  | { step: "confirm-approval"; hash: Hash }
  | { step: "subscribe" }

/**
 * One $KOMP payment attempt. `quoting` asks the server for a quote,
 * `working` is inside the wallet steps, `sent` holds the subscribe hash, and
 * `failed` holds the message to show. Nothing here grants a plan: the page
 * shows a plan only when the billing summary says so.
 */
export type KompPayState =
  | { status: "idle" }
  | { status: "quoting" }
  | { status: "working"; step: KompStep }
  | { status: "sent"; hash: Hash; chainId: number }
  | { status: "failed"; message: string }

export type KompPayEvent =
  | { type: "start" }
  | { type: "progress"; step: KompStep }
  | { type: "sent"; hash: Hash; chainId: number }
  | { type: "failed"; message: string }
  | { type: "reset" }

export const kompPayIdle: KompPayState = { status: "idle" }

export function kompPayBusy(state: KompPayState): boolean {
  return state.status === "quoting" || state.status === "working"
}

/** A second start while one attempt runs is ignored, as are late events. */
export function kompPayReducer(
  state: KompPayState,
  event: KompPayEvent
): KompPayState {
  const busy = kompPayBusy(state)
  switch (event.type) {
    case "start":
      return busy ? state : { status: "quoting" }
    case "progress":
      return busy ? { status: "working", step: event.step } : state
    case "sent":
      return busy
        ? { status: "sent", hash: event.hash, chainId: event.chainId }
        : state
    case "failed":
      return busy ? { status: "failed", message: event.message } : state
    case "reset":
      return busy ? state : kompPayIdle
  }
}

/**
 * Whether the connected wallet can pay `total`, known before any signing.
 * `noGas` is true when the wallet holds no ETH at all on the payment chain,
 * so it cannot pay any network fee. Only zero counts: the fee depends on the
 * gas market and on whether an approval is needed, so a small balance that
 * turns out too low is left to the wallet, whose error the card explains.
 */
export type KompReadiness =
  | { status: "disconnected" }
  | { status: "checking" }
  | { status: "unknown" }
  | { status: "short"; balance: bigint; total: bigint; noGas: boolean }
  | { status: "ready"; balance: bigint; total: bigint; noGas: boolean }

export function kompReadiness(input: {
  address: string | undefined
  balance: bigint | undefined
  balanceFailed: boolean
  total: bigint
  /** The wallet's ETH on the payment chain, undefined until it is read. */
  gas: bigint | undefined
}): KompReadiness {
  const { address, balance, balanceFailed, total, gas } = input
  if (!address) return { status: "disconnected" }
  if (balance === undefined) {
    return balanceFailed ? { status: "unknown" } : { status: "checking" }
  }
  const noGas = gas === BigInt(0)
  return balance < total
    ? { status: "short", balance, total, noGas }
    : { status: "ready", balance, total, noGas }
}

/**
 * Paying is offered when the balance covers the total and the wallet has
 * ETH for the fee, or when the balance could not be read.
 */
export function kompCanPay(readiness: KompReadiness): boolean {
  return (
    (readiness.status === "ready" && !readiness.noGas) ||
    readiness.status === "unknown"
  )
}
