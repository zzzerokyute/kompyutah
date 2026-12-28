import assert from "node:assert/strict"
import test from "node:test"

import { bypassAllowed, maintenanceEnabled } from "./gate.ts"

test("preview always serves the maintenance page", async () => {
  assert.equal(await maintenanceEnabled({ PREVIEW: "1" }), true)
})

test("production stays open until the KV switch is on", async () => {
  assert.equal(await maintenanceEnabled({}), false)
  assert.equal(
    await maintenanceEnabled({
      MAINTENANCE: { get: async () => "0" },
    }),
    false
  )
  assert.equal(
    await maintenanceEnabled({
      MAINTENANCE: { get: async () => "1" },
    }),
    true
  )
})

test("bypass requires the configured secret header", () => {
  const request = new Request("https://example.invalid/", {
    headers: { "x-kompyutah-maintenance-bypass": "secret-value" },
  })
  assert.equal(bypassAllowed(request, {}), false)
  assert.equal(
    bypassAllowed(request, { MAINTENANCE_BYPASS: "secret-value" }),
    true
  )
  assert.equal(
    bypassAllowed(request, { MAINTENANCE_BYPASS: "other-value" }),
    false
  )
})
