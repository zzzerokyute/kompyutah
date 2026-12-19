import assert from "node:assert/strict"
import test from "node:test"

import { robinhood } from "viem/chains"

import { kompTxUrl, robinhoodChain } from "./chains"
import { walletChoices } from "./wallet-choices"

test("without a WalletConnect project ID the dialog has no WalletConnect entry", () => {
  for (const walletConnectProjectId of [undefined, "", "   "]) {
    assert.deepEqual(walletChoices({ walletConnectProjectId, burner: false }), [
      "injected",
      "coinbase",
    ])
  }
})

test("a WalletConnect project ID adds WalletConnect", () => {
  assert.deepEqual(
    walletChoices({ walletConnectProjectId: "abc123", burner: false }),
    ["injected", "coinbase", "walletConnect"]
  )
})

test("the burner is listed only when asked for", () => {
  assert.deepEqual(
    walletChoices({ walletConnectProjectId: undefined, burner: true }),
    ["injected", "coinbase", "burner"]
  )
})

test("Robinhood Chain keeps viem's RPC unless one is configured", () => {
  assert.equal(robinhoodChain(undefined), robinhood)
  assert.equal(robinhoodChain(" "), robinhood)

  const fork = robinhoodChain("http://127.0.0.1:8545")
  assert.equal(fork.id, 4663)
  assert.deepEqual(fork.rpcUrls.default.http, ["http://127.0.0.1:8545"])
})

test("a payment links to the explorer of its chain", () => {
  const hash = `0x${"cd".repeat(32)}` as const
  assert.equal(
    kompTxUrl(4663, hash),
    `${robinhood.blockExplorers?.default.url}/tx/${hash}`
  )
  assert.equal(kompTxUrl(1, hash), null)
})
