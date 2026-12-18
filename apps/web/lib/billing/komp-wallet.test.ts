import assert from "node:assert/strict"
import test from "node:test"

import { BaseError, UserRejectedRequestError, http } from "viem"
import { robinhood } from "viem/chains"
import { createConfig } from "wagmi"

import type { KompStep } from "./komp-pay-state"
import { payWithKomp, walletErrorMessage, type KompQuote } from "./komp-wallet"

const quote: KompQuote = {
  chainId: robinhood.id,
  contract: "0x00000000000000000000000000000000000000c0",
  token: "0x11582724a2ff273b156a88e349b453c6c4288ab4",
  accountId: `0x${"11".repeat(32)}`,
  months: 1,
  pricePerMonth: "1000000000000000000",
  totalAmount: "1000000000000000000",
}

function walletConfig() {
  return createConfig({
    chains: [robinhood],
    transports: { [robinhood.id]: http("http://127.0.0.1:9") },
    storage: null,
  })
}

async function payError(input: KompQuote): Promise<{
  message: string
  steps: KompStep["step"][]
}> {
  const steps: KompStep["step"][] = []
  try {
    await payWithKomp(walletConfig(), input, (next) => steps.push(next.step))
  } catch (error) {
    return { message: walletErrorMessage(error), steps }
  }
  throw new Error("payWithKomp resolved")
}

test("paying with no wallet connected asks to connect, and signs nothing", async () => {
  assert.deepEqual(await payError(quote), {
    message: "Connect a wallet, then try again.",
    steps: ["connect"],
  })
})

test("a quote for a chain the app does not know is refused before the wallet", async () => {
  assert.deepEqual(await payError({ ...quote, chainId: 1 }), {
    message: "Chain 1 is not supported.",
    steps: [],
  })
})

test("a malformed quote is refused before the wallet", async () => {
  assert.deepEqual(await payError({ ...quote, contract: "nope" }), {
    message: "The payment quote was malformed.",
    steps: [],
  })
})

test("a request the user rejects reads as cancelled, however it is wrapped", () => {
  const rejected = new UserRejectedRequestError(new Error("User denied"))
  assert.equal(
    walletErrorMessage(
      new BaseError("Transaction failed", { cause: rejected })
    ),
    "You cancelled the request in your wallet."
  )
  const raw = Object.assign(new Error("User rejected the request."), {
    code: 4001,
  })
  assert.equal(
    walletErrorMessage(new Error("Request failed", { cause: raw })),
    "You cancelled the request in your wallet."
  )
})

test("other wallet errors show their short message", () => {
  assert.equal(
    walletErrorMessage(new BaseError("Insufficient funds for gas.")),
    "Insufficient funds for gas."
  )
  assert.equal(walletErrorMessage("boom"), "The wallet request failed.")
})
