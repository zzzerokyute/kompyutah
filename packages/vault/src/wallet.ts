import {
  type Address,
  type Chain,
  type Hex,
  createPublicClient,
  createWalletClient,
  defineChain,
  http,
  isAddress,
  isHex,
  keccak256,
} from "viem"
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts"
import {
  arbitrum,
  base,
  baseSepolia,
  mainnet,
  optimism,
  sepolia,
} from "viem/chains"

export const robinhoodChain = defineChain({
  id: 4663,
  name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: {
      http: ["https://rpc.mainnet.chain.robinhood.com"],
    },
  },
})

const KNOWN_CHAINS = new Map<number, Chain>([
  [mainnet.id, mainnet],
  [sepolia.id, sepolia],
  [base.id, base],
  [baseSepolia.id, baseSepolia],
  [arbitrum.id, arbitrum],
  [optimism.id, optimism],
  [robinhoodChain.id, robinhoodChain],
])

export function generateEvmWallet(): {
  privateKey: `0x${string}`
  address: `0x${string}`
} {
  const privateKey = generatePrivateKey()
  const account = privateKeyToAccount(privateKey)
  return { privateKey, address: account.address }
}

export function deriveEvmAddress(privateKey: string): `0x${string}` {
  if (!/^0x[0-9a-fA-F]{64}$/.test(privateKey)) {
    throw new Error("Private key must be a 0x-prefixed 32-byte hex string")
  }
  return privateKeyToAccount(privateKey as `0x${string}`).address
}

export function checkWalletPolicy(input: {
  allowedChains: readonly number[]
  maxTxValueWei: string | null
  dailySpendLimitWei: string | null
  spentLast24hWei: bigint
  chainId: number
  valueWei: bigint
}): { ok: true } | { ok: false; code: string; message: string } {
  if (!input.allowedChains.includes(input.chainId)) {
    return {
      ok: false,
      code: "WALLET_CHAIN_NOT_ALLOWED",
      message: `Chain ${input.chainId} is not allowed for this wallet (allowed: ${input.allowedChains.join(", ")})`,
    }
  }
  if (input.valueWei < BigInt(0)) {
    return {
      ok: false,
      code: "WALLET_INVALID_VALUE",
      message: "Transaction value must be non-negative",
    }
  }
  if (input.maxTxValueWei !== null) {
    const cap = BigInt(input.maxTxValueWei)
    if (input.valueWei > cap) {
      return {
        ok: false,
        code: "WALLET_MAX_TX_EXCEEDED",
        message: `Transaction value (${input.valueWei} wei) exceeds per-transaction cap (${cap} wei)`,
      }
    }
  }
  if (input.dailySpendLimitWei !== null) {
    const dailyCap = BigInt(input.dailySpendLimitWei)
    if (input.spentLast24hWei + input.valueWei > dailyCap) {
      return {
        ok: false,
        code: "WALLET_DAILY_LIMIT_EXCEEDED",
        message: `Transaction would exceed 24h spend limit (${input.spentLast24hWei + input.valueWei} > ${dailyCap} wei)`,
      }
    }
  }
  return { ok: true }
}

export async function signWalletMessage(input: {
  privateKey: `0x${string}`
  message: string
}): Promise<{ signature: `0x${string}`; address: `0x${string}` }> {
  const account = privateKeyToAccount(input.privateKey)
  const signature = await account.signMessage({ message: input.message })
  return { signature, address: account.address }
}

export async function signWalletTypedData(input: {
  privateKey: `0x${string}`
  domain: Record<string, unknown>
  types: Record<string, unknown>
  primaryType: string
  message: Record<string, unknown>
}): Promise<{ signature: `0x${string}`; address: `0x${string}` }> {
  const account = privateKeyToAccount(input.privateKey)
  const signature = await account.signTypedData({
    domain: input.domain,
    types: input.types,
    primaryType: input.primaryType,
    message: input.message,
  } as Parameters<typeof account.signTypedData>[0])
  return { signature, address: account.address }
}

export function resolveChainRpcUrl(chainId: number): string | undefined {
  const envOverride = process.env[`VAULT_RPC_${chainId}`]?.trim()
  if (envOverride) return envOverride
  if (chainId === robinhoodChain.id) {
    return (
      process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL?.trim() ||
      robinhoodChain.rpcUrls.default.http[0]
    )
  }
  const known = KNOWN_CHAINS.get(chainId)
  return known?.rpcUrls.default.http[0]
}

function chainForId(chainId: number, rpcUrl?: string): Chain {
  const known = KNOWN_CHAINS.get(chainId)
  if (known) return known
  return defineChain({
    id: chainId,
    name: `Chain ${chainId}`,
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: {
      default: { http: rpcUrl ? [rpcUrl] : [] },
    },
  })
}

const sendQueues = new Map<string, Promise<unknown>>()

/**
 * The nonce is the RPC's pending count, so two sends from one address must not
 * overlap between reading it and broadcasting. This queue covers one vault
 * process. `withSendLock` on the vault repository covers other replicas.
 */
async function inSendOrder<T>(key: string, send: () => Promise<T>): Promise<T> {
  const turn = (sendQueues.get(key) ?? Promise.resolve()).then(send, send)
  sendQueues.set(key, turn)
  try {
    return await turn
  } finally {
    if (sendQueues.get(key) === turn) sendQueues.delete(key)
  }
}

export async function signOrSendWalletTransaction(input: {
  privateKey: `0x${string}`
  chainId: number
  to: string
  valueWei?: string
  data?: string
  broadcast?: boolean
  onBroadcast?: (txHash: `0x${string}`) => Promise<void>
  nonce?: number
  gas?: string
  maxFeePerGas?: string
  maxPriorityFeePerGas?: string
}): Promise<{
  from: `0x${string}`
  nonce: number
  txHash: `0x${string}` | null
  signedTransaction: `0x${string}`
}> {
  if (!isAddress(input.to)) {
    throw new Error(`Invalid recipient address: ${input.to}`)
  }
  const data = input.data?.trim()
  if (data && !isHex(data)) {
    throw new Error("Transaction data must be 0x-prefixed hex")
  }
  const value = input.valueWei ? BigInt(input.valueWei) : BigInt(0)
  const broadcast = input.broadcast !== false
  const account = privateKeyToAccount(input.privateKey)
  const resolvedRpc = resolveChainRpcUrl(input.chainId)
  const chain = chainForId(input.chainId, resolvedRpc)

  const hasAllOfflineFields =
    input.nonce !== undefined &&
    input.gas !== undefined &&
    input.maxFeePerGas !== undefined &&
    input.maxPriorityFeePerGas !== undefined

  if (!broadcast && hasAllOfflineFields) {
    const signedTransaction = await account.signTransaction({
      chainId: input.chainId,
      to: input.to as Address,
      value,
      data: data as Hex | undefined,
      nonce: input.nonce,
      gas: BigInt(input.gas!),
      maxFeePerGas: BigInt(input.maxFeePerGas!),
      maxPriorityFeePerGas: BigInt(input.maxPriorityFeePerGas!),
      type: "eip1559",
    })
    return {
      from: account.address,
      nonce: input.nonce!,
      txHash: null,
      signedTransaction,
    }
  }

  if (!resolvedRpc) {
    throw new Error(`No RPC URL configured for chain ${input.chainId}`)
  }

  const transport = http(resolvedRpc)
  const publicClient = createPublicClient({ chain, transport })
  const walletClient = createWalletClient({ account, chain, transport })

  return inSendOrder(`${input.chainId}:${account.address}`, async () => {
    const request = await walletClient.prepareTransactionRequest({
      account,
      to: input.to as Address,
      value,
      data: data as Hex | undefined,
      nonce: input.nonce,
      gas: input.gas ? BigInt(input.gas) : undefined,
      maxFeePerGas: input.maxFeePerGas ? BigInt(input.maxFeePerGas) : undefined,
      maxPriorityFeePerGas: input.maxPriorityFeePerGas
        ? BigInt(input.maxPriorityFeePerGas)
        : undefined,
    })

    const signedTransaction = await walletClient.signTransaction(request)
    const nonce = Number(request.nonce)

    if (!broadcast) {
      return {
        from: account.address,
        nonce,
        txHash: null,
        signedTransaction,
      }
    }

    const txHash = keccak256(signedTransaction)
    await input.onBroadcast?.(txHash)
    await publicClient.sendRawTransaction({
      serializedTransaction: signedTransaction,
    })
    return {
      from: account.address,
      nonce,
      txHash,
      signedTransaction,
    }
  })
}
