import assert from "node:assert/strict"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import test from "node:test"

import {
  BaseError,
  UserRejectedRequestError,
  defineChain,
  http,
  numberToHex,
} from "viem"
import { robinhood } from "viem/chains"
import { createConfig } from "wagmi"
import { connect } from "wagmi/actions"
import { mock } from "wagmi/connectors"

import type { KompStep } from "./komp-pay-state"
import {
  NO_GAS_MESSAGE,
  payWithKomp,
  walletErrorMessage,
  type KompQuote,
} from "./komp-wallet"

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

/**
 * A JSON-RPC node for one wallet that holds the quoted $KOMP and no ETH. It
 * answers reads, and refuses any transaction the way geth and anvil do.
 */
async function nodeWithoutGas(): Promise<{
  url: string
  sent: string[]
  close: () => void
}> {
  const sent: string[] = []
  const word = (value: bigint) => `0x${value.toString(16).padStart(64, "0")}`
  const answer = (method: string, params: unknown[]) => {
    if (method === "eth_chainId") return { result: numberToHex(robinhood.id) }
    if (method === "eth_call") {
      const data = (params[0] as { data: string }).data
      if (data.startsWith("0xdd62ed3e")) return { result: word(BigInt(0)) }
      return { result: word(BigInt(quote.totalAmount)) }
    }
    if (method === "eth_getBalance") return { result: "0x0" }
    sent.push(method)
    return {
      error: {
        code: -32000,
        message: "insufficient funds for gas * price + value: have 0 want 1",
      },
    }
  }
  const server = createServer((req, res) => {
    let body = ""
    req.on("data", (chunk: Buffer) => (body += chunk.toString()))
    req.on("end", () => {
      const { id, method, params } = JSON.parse(body) as {
        id: number
        method: string
        params: unknown[]
      }
      res.setHeader("content-type", "application/json")
      res.end(JSON.stringify({ jsonrpc: "2.0", id, ...answer(method, params) }))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}`,
    sent,
    close: () => server.close(),
  }
}

test("a wallet with no ETH for gas is told to add ETH on Robinhood Chain, not viem's text", async () => {
  const node = await nodeWithoutGas()
  try {
    const chain = defineChain({
      ...robinhood,
      // No multicall contract, so each read reaches the node as its own call.
      contracts: {},
      rpcUrls: { default: { http: [node.url] } },
    })
    const config = createConfig({
      chains: [chain],
      connectors: [
        mock({ accounts: ["0x00000000000000000000000000000000000000a1"] }),
      ],
      transports: { [chain.id]: http(node.url) },
      storage: null,
    })
    await connect(config, { connector: config.connectors[0]! })
    const steps: KompStep["step"][] = []
    const error = await payWithKomp(config, quote, (next) =>
      steps.push(next.step)
    ).then(
      () => assert.fail("payWithKomp resolved"),
      (failure: unknown) => failure
    )
    assert.ok(node.sent.length > 0, "the wallet asked the node to send")
    assert.equal(steps.at(-1), "approve")
    assert.equal(walletErrorMessage(error), NO_GAS_MESSAGE)
    assert.match(
      NO_GAS_MESSAGE,
      /needs ETH on Robinhood Chain to pay the network fee/
    )
  } finally {
    node.close()
  }
})
