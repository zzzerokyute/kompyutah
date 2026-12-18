import {
  BaseError,
  UserRejectedRequestError,
  createPublicClient,
  createWalletClient,
  custom,
  isAddress,
  isHex,
  type EIP1193Provider,
  type Hash,
} from "viem"
import { robinhood, robinhoodTestnet } from "viem/chains"

import { erc20Abi, kompPayAbi } from "./komppay-abi"

declare global {
  interface Window {
    ethereum?: EIP1193Provider
  }
}

export type KompStep = "connect" | "switch" | "approve" | "subscribe"

const CHAINS = [robinhood, robinhoodTestnet]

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

export function kompTxUrl(chainId: number, hash: Hash): string | null {
  const explorer = CHAINS.find((chain) => chain.id === chainId)?.blockExplorers
    ?.default.url
  return explorer ? `${explorer}/tx/${hash}` : null
}

/**
 * Approve the contract for the quoted total, then subscribe with the quoted
 * monthly price as the cap. Returns the subscribe transaction hash. The
 * entitlement comes from the payment service once it sees the event.
 */
export async function payWithKomp(
  quote: KompQuote,
  onStep: (step: KompStep) => void
): Promise<Hash> {
  const ethereum = window.ethereum
  if (!ethereum) {
    throw new WalletError(
      "No browser wallet found. Install one that supports Robinhood Chain, then try again."
    )
  }
  const chain = CHAINS.find((candidate) => candidate.id === quote.chainId)
  if (!chain) throw new WalletError(`Chain ${quote.chainId} is not supported.`)
  const { contract, token, accountId } = quote
  if (!isAddress(contract) || !isAddress(token) || !isHex(accountId)) {
    throw new WalletError("The payment quote was malformed.")
  }
  const wallet = createWalletClient({ chain, transport: custom(ethereum) })
  const reader = createPublicClient({ chain, transport: custom(ethereum) })

  onStep("connect")
  const [account] = await wallet.requestAddresses()
  if (!account) throw new WalletError("The wallet did not share an address.")

  if ((await wallet.getChainId()) !== chain.id) {
    onStep("switch")
    try {
      await wallet.switchChain({ id: chain.id })
    } catch (error) {
      if (error instanceof UserRejectedRequestError) throw error
      await wallet.addChain({ chain })
    }
    if ((await wallet.getChainId()) !== chain.id) {
      throw new WalletError(
        `Switch your wallet to ${chain.name}, then try again.`
      )
    }
  }

  const maxPricePerMonth = BigInt(quote.pricePerMonth)
  const total = BigInt(quote.totalAmount)
  const price = await reader.readContract({
    address: contract,
    abi: kompPayAbi,
    functionName: "price",
  })
  if (price > maxPricePerMonth) {
    throw new WalletError(
      "The $KOMP price changed since this quote. Start again to see the new price."
    )
  }

  const allowance = await reader.readContract({
    address: token,
    abi: erc20Abi,
    functionName: "allowance",
    args: [account, contract],
  })
  if (allowance < total) {
    onStep("approve")
    const approval = await wallet.writeContract({
      account,
      address: token,
      abi: erc20Abi,
      functionName: "approve",
      args: [contract, total],
    })
    const receipt = await reader.waitForTransactionReceipt({ hash: approval })
    if (receipt.status !== "success") {
      throw new WalletError("The $KOMP approval failed on chain.")
    }
  }

  onStep("subscribe")
  return wallet.writeContract({
    account,
    address: contract,
    abi: kompPayAbi,
    functionName: "subscribe",
    args: [accountId, quote.months, maxPricePerMonth],
  })
}

export function walletErrorMessage(error: unknown): string {
  if (error instanceof WalletError) return error.message
  if (
    error instanceof BaseError &&
    error.walk((cause) => cause instanceof UserRejectedRequestError)
  ) {
    return "You cancelled the request in your wallet."
  }
  if (error instanceof BaseError) return error.shortMessage
  if (error instanceof Error) return error.message
  return "The wallet request failed."
}
