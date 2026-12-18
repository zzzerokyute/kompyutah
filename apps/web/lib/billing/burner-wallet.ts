import type { Wallet } from "@rainbow-me/rainbowkit"
import { rainbowkitBurnerWallet } from "burner-connector"
import type { CreateConnectorFn } from "wagmi"

const CHOSEN_KEY = "kompyutah.burnerWallet.chosen"

function chosen(): boolean {
  try {
    return window.localStorage.getItem(CHOSEN_KEY) === "1"
  } catch {
    return false
  }
}

function remember(value: boolean): void {
  try {
    if (value) window.localStorage.setItem(CHOSEN_KEY, "1")
    else window.localStorage.removeItem(CHOSEN_KEY)
  } catch {
    // Storage can be blocked. The burner then has to be chosen on each visit.
  }
}

/**
 * Development only. A wallet whose key is generated in this browser and kept
 * in localStorage under `burnerWallet.pk`. It signs without a prompt and
 * sends through the chain's RPC, which is NEXT_PUBLIC_ROBINHOOD_RPC_URL when
 * set. Only wagmi-config.ts imports this, behind the development check.
 *
 * burner-connector reports itself authorized from the start, so wagmi's
 * reconnect on page load would connect every visitor to a new burner before
 * they pick a wallet. This wrapper reconnects it only after the user chose it
 * and until they disconnect.
 */
export function burnerWallet(): Wallet {
  const wallet = rainbowkitBurnerWallet()
  return {
    ...wallet,
    createConnector: (details) => {
      const create: CreateConnectorFn = wallet.createConnector(details)
      return (config) => {
        const connector = create(config)
        return {
          ...connector,
          async connect(params) {
            const result = await connector.connect(params)
            remember(true)
            return result
          },
          async disconnect() {
            remember(false)
            await connector.disconnect()
          },
          async isAuthorized() {
            return chosen() && (await connector.isAuthorized())
          },
        }
      }
    },
  }
}
