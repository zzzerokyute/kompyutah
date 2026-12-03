import assert from "node:assert/strict"
import test from "node:test"

import type * as VncModule from "./e2b-vnc-url"

const { buildSandboxPortUrl, e2bVncUrl } = (await import(
  new URL("./e2b-vnc-url.ts", import.meta.url).href
)) as typeof VncModule

const SANDBOX_ID = "sbx-test-001"
const DOMAIN = "e2b.dev"

test("e2bVncUrl builds domain URL without override", () => {
  assert.equal(
    e2bVncUrl(SANDBOX_ID, DOMAIN, ""),
    `https://6080-${SANDBOX_ID}.${DOMAIN}/vnc.html?autoconnect=true&resize=scale`
  )
})

test("e2bVncUrl appends view_only when viewOnly is true", () => {
  assert.equal(
    e2bVncUrl(SANDBOX_ID, DOMAIN, "", { viewOnly: true }),
    `https://6080-${SANDBOX_ID}.${DOMAIN}/vnc.html?autoconnect=true&resize=scale&view_only=true`
  )
})

test("e2bVncUrl rewrites 127.0.0.1 override like buildSandboxPortUrl", () => {
  const override = "http://127.0.0.1:13000"
  const base = buildSandboxPortUrl(SANDBOX_ID, 6080, override)
  assert.equal(
    e2bVncUrl(SANDBOX_ID, undefined, override),
    `${base}/vnc.html?autoconnect=true&resize=scale`
  )
})

test("e2bVncUrl falls back on bad override", () => {
  const override = "not-a-valid-url"
  assert.equal(
    e2bVncUrl(SANDBOX_ID, undefined, override),
    `${override}/vnc.html?autoconnect=true&resize=scale`
  )
})
