import assert from "node:assert/strict"
import test from "node:test"

import {
  kompCanPay,
  kompPayIdle,
  kompPayReducer,
  kompReadiness,
  type KompPayEvent,
  type KompPayState,
} from "./komp-pay-state"

const HASH = `0x${"ab".repeat(32)}` as const
const WALLET = "0x0000000000000000000000000000000000000001"
const WEI = BigInt(1)

function run(events: KompPayEvent[], from: KompPayState = kompPayIdle) {
  return events.reduce(kompPayReducer, from)
}

test("a payment moves from quote through the wallet steps to sent", () => {
  const states = [
    { type: "start" },
    { type: "progress", step: { step: "connect" } },
    { type: "progress", step: { step: "approve" } },
    { type: "progress", step: { step: "confirm-approval", hash: HASH } },
    { type: "progress", step: { step: "subscribe" } },
    { type: "sent", hash: HASH, chainId: 4663 },
  ] satisfies KompPayEvent[]
  let state = kompPayIdle
  const seen: string[] = []
  for (const event of states) {
    state = kompPayReducer(state, event)
    seen.push(state.status === "working" ? state.step.step : state.status)
  }
  assert.deepEqual(seen, [
    "quoting",
    "connect",
    "approve",
    "confirm-approval",
    "subscribe",
    "sent",
  ])
  assert.deepEqual(state, { status: "sent", hash: HASH, chainId: 4663 })
})

test("a second start while a payment runs does not restart it", () => {
  const running = run([
    { type: "start" },
    { type: "progress", step: { step: "approve" } },
  ])
  assert.equal(kompPayReducer(running, { type: "start" }), running)
  assert.equal(kompPayReducer(running, { type: "reset" }), running)
})

test("a failure keeps its message until the next start", () => {
  const failed = run([
    { type: "start" },
    { type: "progress", step: { step: "subscribe" } },
    { type: "failed", message: "You cancelled the request in your wallet." },
  ])
  assert.deepEqual(failed, {
    status: "failed",
    message: "You cancelled the request in your wallet.",
  })
  assert.deepEqual(kompPayReducer(failed, { type: "start" }), {
    status: "quoting",
  })
})

test("wallet events after a payment ended are ignored", () => {
  const sent = run([
    { type: "start" },
    { type: "sent", hash: HASH, chainId: 4663 },
  ])
  assert.equal(
    kompPayReducer(sent, { type: "progress", step: { step: "approve" } }),
    sent
  )
  assert.equal(kompPayReducer(sent, { type: "failed", message: "late" }), sent)
  assert.equal(
    kompPayReducer(kompPayIdle, { type: "sent", hash: HASH, chainId: 1 }),
    kompPayIdle
  )
})

test("a wallet short of the total cannot pay, before anything is signed", () => {
  const short = kompReadiness({
    address: "0x0000000000000000000000000000000000000001",
    balance: BigInt(5),
    balanceFailed: false,
    total: BigInt(6),
    gas: WEI,
  })
  assert.equal(short.status, "short")
  assert.equal(kompCanPay(short), false)

  const exact = kompReadiness({
    address: "0x0000000000000000000000000000000000000001",
    balance: BigInt(6),
    balanceFailed: false,
    total: BigInt(6),
    gas: WEI,
  })
  assert.equal(exact.status, "ready")
  assert.equal(kompCanPay(exact), true)
})

test("no wallet, or a balance still loading, cannot pay yet", () => {
  const none = kompReadiness({
    address: undefined,
    balance: undefined,
    balanceFailed: false,
    total: BigInt(1),
    gas: undefined,
  })
  assert.equal(none.status, "disconnected")
  assert.equal(kompCanPay(none), false)

  const loading = kompReadiness({
    address: "0x0000000000000000000000000000000000000001",
    balance: undefined,
    balanceFailed: false,
    total: BigInt(1),
    gas: undefined,
  })
  assert.equal(loading.status, "checking")
  assert.equal(kompCanPay(loading), false)
})

test("an unreadable balance still lets the wallet try, which checks again", () => {
  const unknown = kompReadiness({
    address: "0x0000000000000000000000000000000000000001",
    balance: undefined,
    balanceFailed: true,
    total: BigInt(1),
    gas: undefined,
  })
  assert.equal(unknown.status, "unknown")
  assert.equal(kompCanPay(unknown), true)
})

test("a wallet with $KOMP but no ETH for the fee cannot pay, before anything is signed", () => {
  const noGas = kompReadiness({
    address: WALLET,
    balance: BigInt(6),
    balanceFailed: false,
    total: BigInt(6),
    gas: BigInt(0),
  })
  assert.deepEqual(noGas, {
    status: "ready",
    balance: BigInt(6),
    total: BigInt(6),
    noGas: true,
  })
  assert.equal(kompCanPay(noGas), false)

  const shortAndNoGas = kompReadiness({
    address: WALLET,
    balance: BigInt(5),
    balanceFailed: false,
    total: BigInt(6),
    gas: BigInt(0),
  })
  assert.equal(shortAndNoGas.status, "short")
  assert.equal(shortAndNoGas.status === "short" && shortAndNoGas.noGas, true)
  assert.equal(kompCanPay(shortAndNoGas), false)
})

test("any ETH, or an ETH balance not read yet, leaves Pay to the wallet", () => {
  for (const gas of [WEI, undefined]) {
    const readiness = kompReadiness({
      address: WALLET,
      balance: BigInt(6),
      balanceFailed: false,
      total: BigInt(6),
      gas,
    })
    assert.equal(kompCanPay(readiness), true, String(gas))
  }
})
