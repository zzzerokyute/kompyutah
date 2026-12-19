export type WalletChoice = "injected" | "coinbase" | "walletConnect" | "burner"

/**
 * The wallets the connect dialog lists. Browser wallets that announce
 * themselves (EIP-6963) are listed by wagmi on top of these. WalletConnect
 * needs a project ID, so it is left out when there is none.
 */
export function walletChoices(input: {
  walletConnectProjectId: string | undefined
  burner: boolean
}): WalletChoice[] {
  const choices: WalletChoice[] = ["injected", "coinbase"]
  if (input.walletConnectProjectId?.trim()) choices.push("walletConnect")
  if (input.burner) choices.push("burner")
  return choices
}
