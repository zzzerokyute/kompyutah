import assert from "node:assert/strict"
import test from "node:test"

import type * as DisplayModule from "./desktop-display"

const {
  displayAnswered,
  displayIsProbeable,
  displayRetryDelayMs,
  waitForDisplay,
} = (await import(
  new URL("./desktop-display.ts", import.meta.url).href
)) as typeof DisplayModule

function clock() {
  let at = 0
  const slept: number[] = []
  return {
    now: () => at,
    sleep: async (ms: number) => {
      slept.push(ms)
      at += ms
    },
    slept,
  }
}

test("the frame waits through 502s until noVNC answers, without a reload", async () => {
  const answers = [false, false, false, true]
  const time = clock()
  const result = await waitForDisplay({
    probe: async () => answers.shift() ?? true,
    sleep: time.sleep,
    now: time.now,
  })
  assert.equal(result, "ready")
  assert.deepEqual(time.slept, [500, 1000, 2000])
})

test("a display that never answers ends in a visible error after the bounded wait", async () => {
  const time = clock()
  const result = await waitForDisplay({
    probe: async () => false,
    sleep: time.sleep,
    now: time.now,
    waitMs: 20_000,
  })
  assert.equal(result, "unreachable")
  assert.ok(time.now() < 20_000)
  assert.ok(time.slept.every((ms) => ms <= 4000))
})

test("a probe that throws counts as not answered", async () => {
  let calls = 0
  const time = clock()
  const result = await waitForDisplay({
    probe: async () => {
      calls += 1
      if (calls === 1) throw new TypeError("network error")
      return true
    },
    sleep: time.sleep,
    now: time.now,
  })
  assert.equal(result, "ready")
})

test("leaving the page stops the wait", async () => {
  const time = clock()
  let gone = false
  const result = await waitForDisplay({
    probe: async () => {
      gone = true
      return false
    },
    sleep: time.sleep,
    now: time.now,
    cancelled: () => gone,
  })
  assert.equal(result, "cancelled")
})

test("only the proxy's HTML page counts as the display answering", () => {
  assert.equal(displayAnswered(200, "text/html; charset=utf-8"), true)
  assert.equal(displayAnswered(502, "application/json"), false)
  assert.equal(displayAnswered(200, "application/json"), false)
  assert.equal(displayAnswered(404, "text/html"), false)
})

test("only a same-origin frame is probed", () => {
  const origin = "http://localhost:3000"
  assert.equal(
    displayIsProbeable(
      "http://localhost:3000/api/desktop/vnc/d1/vnc.html?autoconnect=true",
      origin
    ),
    true
  )
  assert.equal(
    displayIsProbeable("https://6080-abc.e2b.app/vnc.html", origin),
    false
  )
})

test("retries back off to at most four seconds", () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 9].map(displayRetryDelayMs),
    [500, 1000, 2000, 4000, 4000, 4000]
  )
})
