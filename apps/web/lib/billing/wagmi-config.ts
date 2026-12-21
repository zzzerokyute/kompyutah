import { connectorsForWallets, type WalletList } from "@rainbow-me/rainbowkit"
import {
  coinbaseWallet,
  injectedWallet,
  walletConnectWallet,
} from "@rainbow-me/rainbowkit/wallets"
import { robinhoodTestnet } from "viem/chains"
import { createConfig, http, type Config } from "wagmi"

import { robinhoodChain } from "./chains"
import { walletChoices, type WalletChoice } from "./wallet-choices"

const APP_NAME = "Kompyutah"

type CreateWallet = WalletList[number]["wallets"][number]

/**
 * The wagmi config for the $KOMP checkout. The burner wallet is imported
 * only in development with NEXT_PUBLIC_KOMP_BURNER=1, so a production build
 * does not contain it.
 */
export async function createWalletConfig(): Promise<Config> {
  const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim()
  let burner: CreateWallet | null = null
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.NEXT_PUBLIC_KOMP_BURNER === "1"
  ) {
    burner = (await import("./burner-wallet")).burnerWallet
  }

  const factories: Record<WalletChoice, CreateWallet | null> = {
    injected: injectedWallet,
    coinbase: coinbaseWallet,
    walletConnect: walletConnectWallet,
    burner,
  }
  const wallets = walletChoices({
    walletConnectProjectId: projectId,
    burner: burner !== null,
  }).flatMap((choice) => factories[choice] ?? [])

  const connectors = connectorsForWallets([{ groupName: "Wallets", wallets }], {
    appName: APP_NAME,
    projectId: projectId ?? "",
  })
  const robinhood = robinhoodChain(process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL)
  return createConfig({
    chains: [robinhood, robinhoodTestnet],
    connectors,
    transports: {
      [robinhood.id]: http(),
      [robinhoodTestnet.id]: http(),
    },
    // Rehydrate and reconnect once, in an effect. With ssr false, wagmi's
    // <Hydrate> calls reconnect() on every render of the provider, which
    // writes the wallet store while React renders and makes React warn
    // "Cannot update a component while rendering a different component".
    ssr: true,
  })
}
