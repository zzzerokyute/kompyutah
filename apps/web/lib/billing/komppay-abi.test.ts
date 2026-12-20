import assert from "node:assert/strict"
import test from "node:test"

import { getAbiItem, toEventSelector, toFunctionSelector } from "viem"

import { kompPayAbi } from "./komppay-abi"

// From komppay's build output for the deployed contract:
// cast keccak "Subscribed(bytes32,address,uint8,uint256,uint256,uint256,uint256)"
const SUBSCRIBED_TOPIC =
  "0x55d2a2f616096ccc05faf7238d4e02c974639bddab43bc7e72ba34b1a54fbb03"

test("the Subscribed event matches the one KompPay emits", () => {
  const event = getAbiItem({ abi: kompPayAbi, name: "Subscribed" })
  assert.equal(toEventSelector(event), SUBSCRIBED_TOPIC)
})

test("subscribe and price match KompPay's selectors", () => {
  assert.equal(
    toFunctionSelector(getAbiItem({ abi: kompPayAbi, name: "subscribe" })),
    "0x1842b53c"
  )
  assert.equal(
    toFunctionSelector(getAbiItem({ abi: kompPayAbi, name: "price" })),
    "0xa035b1fe"
  )
})
