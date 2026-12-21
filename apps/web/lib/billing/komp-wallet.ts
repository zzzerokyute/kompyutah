import { isAddress, isHex, type Hash } from "viem"
import type { Config } from "wagmi"
import {
  getAccount,
  readContract,
  simulateContract,
  switchChain,
  waitForTransactionReceipt,
  writeContract,
} from "wagmi/actions"

import type { KompStep } from "./komp-pay-state"
import { erc20Abi, kompPayAbi } from "./komppay-abi"
import { formatKomp } from "./price"

class WalletError extends Error {}

/** The quote from POST /api/billing/checkout/komp. */
export type KompQuote = {
  chainId: number
  contract: string
  token: string
  accountId: string
  months: number
  pricePerMonth: string
  totalAmount: string
}

/**
 * Pay a quote from the connected wallet: switch to the quote's chain, check
 * the price against the quoted cap and the balance against the total,
 * approve the total unless the allowance already covers it, wait for the
 * approval to confirm, then subscribe with the quoted monthly price as the
 * cap. Returns the subscribe transaction hash. The plan starts only when the
 * payment service sees the event.
 */
export async function payWithKomp(
  config: Config,
  quote: KompQuote,
  onStep: (step: KompStep) => void
): Promise<Hash> {
  const chain = config.chains.find(
    (candidate) => candidate.id === quote.chainId
  )
  if (!chain) throw new WalletError(`Chain ${quote.chainId} is not supported.`)
  const { contract, token, accountId } = quote
  if (!isAddress(contract) || !isAddress(token) || !isHex(accountId)) {
    throw new WalletError("The payment quote was malformed.")
  }
  const chainId = chain.id

  onStep({ step: "connect" })
  const connected = getAccount(config)
  const account = connected.address
  if (connected.status !== "connected" || !account) {
    throw new WalletError("Connect a wallet, then try again.")
  }

  if (connected.chainId !== chainId) {
    onStep({ step: "switch" })
    await switchChain(config, { chainId })
    if (getAccount(config).chainId !== chainId) {
      throw new WalletError(
        `Switch your wallet to ${chain.name}, then try again.`
      )
    }
  }

  const maxPricePerMonth = BigInt(quote.pricePerMonth)
  const total = BigInt(quote.totalAmount)
  const [price, balance, allowance] = await Promise.all([
    readContract(config, {
      chainId,
      address: contract,
      abi: kompPayAbi,
      functionName: "price",
    }),
    readContract(config, {
      chainId,
      address: token,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [account],
    }),
    readContract(config, {
      chainId,
      address: token,
      abi: erc20Abi,
      functionName: "allowance",
      args: [account, contract],
    }),
  ])
  if (price > maxPricePerMonth) {
    throw new WalletError(
      "The $KOMP price changed since this quote. Start again to see the new price."
    )
  }
  if (balance < total) {
    throw new WalletError(
      `Not enough $KOMP. This wallet holds ${formatKomp(balance, 4, "down")} KOMP and the total is ${formatKomp(total)} KOMP.`
    )
  }

  if (allowance < total) {
    onStep({ step: "approve" })
    const approval = await writeContract(config, {
      chainId,
      account,
      address: token,
      abi: erc20Abi,
      functionName: "approve",
      args: [contract, total],
    })
    onStep({ step: "confirm-approval", hash: approval })
    const receipt = await waitForTransactionReceipt(config, {
      chainId,
      hash: approval,
    })
    if (receipt.status !== "success") {
      throw new WalletError("The $KOMP approval failed on chain.")
    }
  }

  onStep({ step: "subscribe" })
  const { request } = await simulateContract(config, {
    chainId,
    account,
    address: contract,
    abi: kompPayAbi,
    functionName: "subscribe",
    args: [accountId, quote.months, maxPricePerMonth],
  })
  return writeContract(config, request)
}

function causes(error: unknown): unknown[] {
  const chain: unknown[] = []
  let current = error
  while (current && typeof current === "object" && chain.length < 16) {
    chain.push(current)
    current = "cause" in current ? current.cause : undefined
  }
  return chain
}

function rejectedByUser(error: unknown): boolean {
  return causes(error).some(
    (cause) =>
      cause !== null &&
      typeof cause === "object" &&
      (("code" in cause && cause.code === 4001) ||
        ("name" in cause && cause.name === "UserRejectedRequestError"))
  )
}

/**
 * viem turns a node's "insufficient funds" answer into InsufficientFundsError,
 * somewhere in the chain of causes. Matched by name, because a wallet such as
 * the burner can throw it from its own copy of viem.
 */
function lacksGas(error: unknown): boolean {
  return causes(error).some(
    (cause) =>
      cause !== null &&
      typeof cause === "object" &&
      "name" in cause &&
      cause.name === "InsufficientFundsError"
  )
}

export const NO_GAS_MESSAGE =
  "This wallet needs ETH on Robinhood Chain to pay the network fee. Add some ETH to it, then try again."

export function walletErrorMessage(error: unknown): string {
  if (error instanceof WalletError) return error.message
  if (rejectedByUser(error)) return "You cancelled the request in your wallet."
  if (lacksGas(error)) return NO_GAS_MESSAGE
  if (
    error &&
    typeof error === "object" &&
    "shortMessage" in error &&
    typeof error.shortMessage === "string"
  ) {
    return error.shortMessage
  }
  if (error instanceof Error) return error.message
  return "The wallet request failed."
}
