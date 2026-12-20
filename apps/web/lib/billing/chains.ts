import type { Chain, Hash } from "viem"
import { robinhood, robinhoodTestnet } from "viem/chains"

/**
 * Robinhood Chain with its RPC replaced by `rpcUrl` when one is given. The
 * chain id stays 4663, so a local fork of mainnet works with real wallets.
 */
export function robinhoodChain(rpcUrl: string | undefined): Chain {
  const url = rpcUrl?.trim()
  if (!url) return robinhood
  return { ...robinhood, rpcUrls: { default: { http: [url] } } }
}

export function kompTxUrl(chainId: number, hash: Hash): string | null {
  const explorer = [robinhood, robinhoodTestnet].find(
    (chain) => chain.id === chainId
  )?.blockExplorers?.default.url
  return explorer ? `${explorer}/tx/${hash}` : null
}
