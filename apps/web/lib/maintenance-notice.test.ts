import assert from "node:assert/strict"
import test from "node:test"

import { maintenanceNotice } from "./maintenance-notice"

test("maintenanceNotice stays off when the env value is empty", () => {
  assert.equal(maintenanceNotice(undefined), null)
  assert.equal(maintenanceNotice(""), null)
  assert.equal(maintenanceNotice("   "), null)
})

test("maintenanceNotice returns the configured copy", () => {
  assert.equal(
    maintenanceNotice("  Desktops move during the maintenance window.  "),
    "Desktops move during the maintenance window."
  )
})
