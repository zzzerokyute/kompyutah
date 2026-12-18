// The one place a driver connects a wallet. Swap this file's connectWallet when the
// billing page changes how it finds wallets (for example RainbowKit with a burner).
//
// Today's billing code (extension-only) calls window.ethereum directly, for writes and
// for every read. So connectWallet injects an EIP-1193 provider before any page script
// runs. The provider is a thin bridge: the page's requests go to this Node process, which
// signs transactions with a real local key (viem) and sends them to the fork's RPC.
// Every other method is forwarded to that RPC unchanged. Nothing is faked: the chain id,
// balances, receipts and logs are the fork's. The provider also announces itself over
// EIP-6963, which wagmi and RainbowKit use to list injected wallets.
import { viem } from "./lib.mjs"

export function newBurnerKey() {
  return viem().accounts.generatePrivateKey()
}

async function rpc(url, method, params = []) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  })
  const body = await response.json()
  if (body.error)
    throw Object.assign(new Error(body.error.message), {
      code: body.error.code,
      data: body.error.data,
    })
  return body.result
}

export async function connectWallet(context, { privateKey, rpcUrl, log }) {
  const { createWalletClient, defineChain, http, hexToBigInt } = viem()
  const account = viem().accounts.privateKeyToAccount(privateKey)
  const chainId = Number.parseInt(await rpc(rpcUrl, "eth_chainId"), 16)
  const chain = defineChain({
    id: chainId,
    name: `fork ${chainId}`,
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
  })
  const wallet = createWalletClient({ account, chain, transport: http(rpcUrl) })
  const calls = []
  const sent = []

  async function handle(method, params) {
    switch (method) {
      case "eth_requestAccounts":
      case "eth_accounts":
        return [account.address]
      case "eth_chainId":
        return `0x${chainId.toString(16)}`
      case "net_version":
        return String(chainId)
      case "wallet_switchEthereumChain": {
        const wanted = Number.parseInt(params?.[0]?.chainId ?? "0x0", 16)
        if (wanted === chainId) return null
        throw Object.assign(
          new Error(`this wallet is on chain ${chainId} only`),
          { code: 4902 }
        )
      }
      case "wallet_addEthereumChain":
        return null
      case "wallet_requestPermissions":
      case "wallet_getPermissions":
        return [{ parentCapability: "eth_accounts" }]
      case "eth_sendTransaction": {
        const tx = params[0]
        const hash = await wallet.sendTransaction({
          to: tx.to,
          data: tx.data ?? tx.input,
          value: tx.value ? hexToBigInt(tx.value) : undefined,
          gas: tx.gas ? hexToBigInt(tx.gas) : undefined,
        })
        sent.push({ to: tx.to, data: tx.data ?? tx.input, hash })
        log(
          `wallet sent ${hash} to ${tx.to} selector ${(tx.data ?? "").slice(0, 10)}`
        )
        return hash
      }
      case "personal_sign":
        return account.signMessage({ message: { raw: params[0] } })
      case "eth_signTypedData_v4":
        return account.signTypedData(JSON.parse(params[1]))
      default:
        return rpc(rpcUrl, method, params ?? [])
    }
  }

  await context.exposeBinding(
    "__verifyWallet",
    async (_source, { method, params }) => {
      calls.push(method)
      try {
        return { result: await handle(method, params) }
      } catch (error) {
        return {
          error: {
            code: error.code ?? -32603,
            message: error.shortMessage ?? error.message,
          },
        }
      }
    }
  )

  await context.addInitScript(() => {
    const listeners = new Map()
    const provider = {
      isVerifyWallet: true,
      async request({ method, params }) {
        const answer = await window.__verifyWallet({ method, params })
        if (answer.error)
          throw Object.assign(new Error(answer.error.message), {
            code: answer.error.code,
          })
        return answer.result
      },
      on(event, fn) {
        listeners.set(event, [...(listeners.get(event) ?? []), fn])
        return provider
      },
      removeListener(event, fn) {
        listeners.set(
          event,
          (listeners.get(event) ?? []).filter((x) => x !== fn)
        )
        return provider
      },
    }
    window.ethereum = provider
    const info = {
      uuid: "6f1c1b6e-0b8a-4a53-9a43-3b7f1d0c9e11",
      name: "Verify Wallet",
      icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'%3E%3Crect width='8' height='8'/%3E%3C/svg%3E",
      rdns: "invalid.kompyutah.verify",
    }
    const announce = () =>
      window.dispatchEvent(
        new CustomEvent("eip6963:announceProvider", {
          detail: Object.freeze({ info, provider }),
        })
      )
    window.addEventListener("eip6963:requestProvider", announce)
    announce()
  })

  log(`wallet ${account.address} bridged to ${rpcUrl} (chain ${chainId})`)
  return { address: account.address, chainId, calls, sent }
}
