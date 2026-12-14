import assert from "node:assert/strict"
import test from "node:test"

import type * as ConsoleModule from "./desktop-console"

const {
  applySyncEntitlementUsage,
  desktopStartDisabled,
  desktopStreamShouldConnect,
  shouldRefetchAfterUtcMidnight,
  utcDayKey,
} = (await import(
  new URL("./desktop-console.ts", import.meta.url).href
)) as typeof ConsoleModule

test("start stays disabled while the desktop is starting", () => {
  assert.equal(desktopStartDisabled({ busy: false, status: "starting" }), true)
  assert.equal(desktopStartDisabled({ busy: false, status: "stopped" }), false)
  assert.equal(desktopStartDisabled({ busy: true, status: "stopped" }), true)
})

test("the desktop stream stays connected when the tab is hidden", () => {
  assert.equal(
    desktopStreamShouldConnect({ mounted: true, desktopId: "desk-1" }),
    true
  )
  assert.equal(
    desktopStreamShouldConnect({ mounted: false, desktopId: "desk-1" }),
    false
  )
  assert.equal(
    desktopStreamShouldConnect({ mounted: true, desktopId: null }),
    false
  )
})

test("sync replaces today's call count instead of only adding live events", () => {
  const next = applySyncEntitlementUsage(
    { mcpCallsToday: 4, snapshotCount: 1 },
    { entitlement: { usage: { mcpCallsToday: 9, snapshotCount: 2 } } }
  )
  assert.deepEqual(next, { mcpCallsToday: 9, snapshotCount: 2 })
})

test("the desktop is refetched once after UTC midnight", () => {
  const fetchedDay = utcDayKey(new Date("2026-12-13T23:50:00.000Z"))
  assert.equal(
    shouldRefetchAfterUtcMidnight({
      fetchedDay,
      now: new Date("2026-12-13T23:59:00.000Z"),
    }),
    false
  )
  assert.equal(
    shouldRefetchAfterUtcMidnight({
      fetchedDay,
      now: new Date("2026-12-14T00:00:01.000Z"),
    }),
    true
  )
})
