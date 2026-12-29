import assert from "node:assert/strict"
import test from "node:test"

import type * as ConsoleModule from "./desktop-console"

const {
  applySyncEntitlementUsage,
  desktopStartDisabled,
  desktopStreamShouldConnect,
  readErrorMessage,
  nextVncFrameSrc,
  setVncFrameViewOnly,
  shouldRefetchAfterUtcMidnight,
  utcDayKey,
} = (await import(
  new URL("./desktop-console.ts", import.meta.url).href
)) as typeof ConsoleModule

test("desktop errors keep a short API message and hide HTML bodies", () => {
  assert.equal(
    readErrorMessage(
      { value: { message: "The desktop host is not available." } },
      "Failed to start cloud desktop"
    ),
    "The desktop host is not available."
  )
  assert.equal(
    readErrorMessage(
      {
        value:
          "<!DOCTYPE html><html><body>502 Bad Gateway cloudflare</body></html>",
      },
      "Failed to start cloud desktop"
    ),
    "Failed to start cloud desktop"
  )
  assert.equal(
    readErrorMessage(
      { message: "<html>error</html>" },
      "Failed to start cloud desktop"
    ),
    "Failed to start cloud desktop"
  )
  assert.equal(
    readErrorMessage(
      { value: "x".repeat(400) },
      "Failed to start cloud desktop"
    ),
    "Failed to start cloud desktop"
  )
})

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

const page = "https://app.example.com"
const watch = `${page}/api/desktop/vnc/d1/vnc.html?autoconnect=true&view_only=true`
const control = `${page}/api/desktop/vnc/d1/vnc.html?autoconnect=true`

test("a same-origin noVNC frame keeps its src when only view_only changes", () => {
  assert.equal(
    nextVncFrameSrc({ current: watch, next: control, pageOrigin: page }),
    watch
  )
  assert.equal(
    nextVncFrameSrc({ current: control, next: watch, pageOrigin: page }),
    control
  )
})

test("a noVNC frame reloads for another stream, another origin, or none", () => {
  const other = control.replace("/d1/", "/d2/")
  assert.equal(
    nextVncFrameSrc({ current: watch, next: other, pageOrigin: page }),
    other
  )
  const remoteWatch = "https://e2b.example.net/vnc.html?view_only=true"
  const remoteControl = "https://e2b.example.net/vnc.html"
  assert.equal(
    nextVncFrameSrc({
      current: remoteWatch,
      next: remoteControl,
      pageOrigin: page,
    }),
    remoteControl
  )
  assert.equal(
    nextVncFrameSrc({ current: watch, next: null, pageOrigin: page }),
    null
  )
  assert.equal(
    nextVncFrameSrc({ current: null, next: control, pageOrigin: page }),
    control
  )
})

function fakeFrame(checked: boolean) {
  const control = {
    checked,
    changes: 0,
    dispatchEvent(event: Event) {
      if (event.type === "change") this.changes += 1
      return true
    },
  }
  const frame = {
    contentDocument: {
      getElementById: (id: string) =>
        id === "noVNC_setting_view_only" ? control : null,
    } as unknown as Document,
  }
  return { frame, control }
}

test("view-only flips noVNC's setting in place and fires its change handler", () => {
  const { frame, control } = fakeFrame(true)
  setVncFrameViewOnly(frame, false)
  assert.equal(control.checked, false)
  assert.equal(control.changes, 1)
  setVncFrameViewOnly(frame, false)
  assert.equal(control.changes, 1)
})

test("view-only does nothing for a frame it cannot read", () => {
  assert.doesNotThrow(() =>
    setVncFrameViewOnly({ contentDocument: null }, false)
  )
})
