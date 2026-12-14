import assert from "node:assert/strict"
import test from "node:test"

import { reportedVncPort, vncUrlForPort } from "./vnc-port"

test("a reported port replaces the saved port and the url uses that port", () => {
  const calls: Array<number | "hash"> = []
  const saved = reportedVncPort(null, 20011)
  const url = vncUrlForPort(
    saved,
    null,
    (port) => {
      calls.push(port)
      return `http://127.0.0.1:${port}/vnc.html`
    },
    () => {
      calls.push("hash")
      return "http://127.0.0.1:20111/vnc.html"
    }
  )
  assert.equal(saved, 20011)
  assert.equal(url, "http://127.0.0.1:20011/vnc.html")
  assert.deepEqual(calls, [20011])
})

test("a missing port keeps the previous port", () => {
  assert.equal(reportedVncPort(20011, undefined), 20011)
})
