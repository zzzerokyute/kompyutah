import assert from "node:assert/strict"
import test from "node:test"

import type * as UrlModule from "./url"

const { parseVncHttpPath, safeVncAssetPath, toBrowserVncUrl } = (await import(
  new URL("./url.ts", import.meta.url).href
)) as typeof UrlModule

const origin = "https://kompyutah.example"
const desktopId = "desk_1"

test("a loopback microsandbox URL becomes a same-origin noVNC page", () => {
  const href = toBrowserVncUrl({
    storedUrl: "http://127.0.0.1:20021/vnc.html?autoconnect=true&resize=scale",
    desktopId,
    origin,
    viewOnly: true,
  })
  const url = new URL(href ?? "")
  assert.equal(url.origin, origin)
  assert.equal(url.pathname, `/api/desktop/vnc/${desktopId}/vnc.html`)
  assert.equal(url.searchParams.get("autoconnect"), "true")
  assert.equal(url.searchParams.get("resize"), "scale")
  assert.equal(
    url.searchParams.get("path"),
    `api/desktop/vnc/${desktopId}/websockify`
  )
  assert.equal(url.searchParams.get("view_only"), "true")
})

test("an E2B URL stays on its host and only toggles view_only", () => {
  const stored =
    "https://6080-sbx.e2b.dev/vnc.html?autoconnect=true&resize=scale"
  const watching = toBrowserVncUrl({
    storedUrl: stored,
    desktopId,
    origin,
    viewOnly: true,
  })
  const controlling = toBrowserVncUrl({
    storedUrl: stored,
    desktopId,
    origin,
    viewOnly: false,
  })
  assert.equal(
    watching,
    "https://6080-sbx.e2b.dev/vnc.html?autoconnect=true&resize=scale&view_only=true"
  )
  assert.equal(controlling, stored)
})

test("a non-loopback microsandbox host stays direct", () => {
  const stored = "http://desktop.internal:20021/vnc.html?autoconnect=true"
  const href = toBrowserVncUrl({
    storedUrl: stored,
    desktopId,
    origin,
    viewOnly: false,
  })
  assert.equal(href, stored)
})

test("asset paths stay inside the noVNC tree", () => {
  assert.equal(safeVncAssetPath("vnc.html"), "vnc.html")
  assert.equal(safeVncAssetPath("app/ui.js"), "app/ui.js")
  assert.equal(safeVncAssetPath("../etc/passwd"), null)
  assert.equal(safeVncAssetPath("websockify"), null)
  assert.equal(
    parseVncHttpPath("/api/desktop/vnc/desk_1/core/rfb.js")?.asset,
    "core/rfb.js"
  )
  assert.equal(parseVncHttpPath("/api/desktop/vnc/desk_1/websockify"), null)
})
