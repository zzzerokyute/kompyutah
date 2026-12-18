/**
 * Development only. A wallet whose key is generated in this browser and kept
 * in localStorage under `burnerWallet.pk`. It signs without a prompt and
 * sends through the chain's RPC, which is NEXT_PUBLIC_ROBINHOOD_RPC_URL when
 * set. Only wagmi-config.ts imports this, behind the development check.
 */
export { rainbowkitBurnerWallet as burnerWallet } from "burner-connector"
