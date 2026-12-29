import assert from "node:assert/strict"
import test from "node:test"

import { DesktopRuntimeError } from "@kompyutah/guest"

import {
  hostMayStillBeWorking,
  hostRequestError,
  hostRpcTimeoutMs,
} from "./host-rpc-outcome"

function natsError(code: string): Error {
  return Object.assign(new Error(code), { code })
}

test("an upgrade gets longer than the two 120 s scripts it runs plus its boots", () => {
  assert.ok(hostRpcTimeoutMs("upgrade") >= 2 * 120_000 + 5 * 60_000)
  assert.equal(hostRpcTimeoutMs("shell"), 120_000)
})

test("a request that timed out or lost its connection may still be running", () => {
  for (const code of ["TIMEOUT", "CONNECTION_CLOSED"]) {
    assert.equal(hostMayStillBeWorking(hostRequestError(natsError(code))), true)
  }
})

test("a request no host received, or that the host refused, is finished", () => {
  assert.equal(hostMayStillBeWorking(hostRequestError(natsError("503"))), false)
  assert.equal(
    hostMayStillBeWorking(
      new DesktopRuntimeError("tar failed", 502, "MSB_UPGRADE_BACKUP_FAILED")
    ),
    false
  )
})

test("a missing host or a silent host is an application 503, not 502", () => {
  const missing = hostRequestError(natsError("503"))
  assert.equal(missing.status, 503)
  assert.equal(missing.message, "The desktop host is not available.")
  const silent = hostRequestError(natsError("TIMEOUT"))
  assert.equal(silent.status, 503)
  assert.equal(silent.message, "The desktop host did not answer in time.")
})
