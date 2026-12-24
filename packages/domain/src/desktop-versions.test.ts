import assert from "node:assert/strict"
import { test } from "node:test"

import {
  describeDesktopUpdate,
  latestDesktopRelease,
  LEGACY_DESKTOP_VERSION,
} from "./desktop-versions"

test("latestDesktopRelease defaults to v2", () => {
  const latest = latestDesktopRelease()
  assert.equal(latest.version, "2")
  assert.equal(latest.label, "v2")
  assert.ok(latest.highlights.length > 0)
})

test("describeDesktopUpdate flags legacy v1 desktops as upgradable", () => {
  const update = describeDesktopUpdate(LEGACY_DESKTOP_VERSION)
  assert.equal(update.currentVersion, "1")
  assert.equal(update.latestVersion, "2")
  assert.equal(update.available, true)
  assert.ok(update.highlights.length > 0)
})

test("describeDesktopUpdate treats missing version as v1", () => {
  const update = describeDesktopUpdate(null)
  assert.equal(update.currentVersion, "1")
  assert.equal(update.available, true)
})

test("describeDesktopUpdate returns unavailable when already on latest", () => {
  const update = describeDesktopUpdate("2")
  assert.equal(update.available, false)
})

test("describeDesktopUpdate honors DESKTOP_IMAGE_VERSION override", () => {
  const update = describeDesktopUpdate("2", "3")
  assert.equal(update.latestVersion, "3")
  assert.equal(update.available, true)
})
