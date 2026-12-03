import assert from "node:assert/strict"
import test from "node:test"

import type * as HeadersModule from "./security-headers"

const { contentSecurityPolicy, microsandboxFrameSources, securityHeaders } =
  (await import(
    new URL("./security-headers.ts", import.meta.url).href
  )) as typeof HeadersModule

test("microsandboxFrameSources allows the noVNC host on any port", () => {
  assert.deepEqual(microsandboxFrameSources("127.0.0.1"), [
    "http://127.0.0.1:*",
    "https://127.0.0.1:*",
  ])
  assert.deepEqual(microsandboxFrameSources("  "), [])
  assert.deepEqual(microsandboxFrameSources("http://evil"), [])
})

test("production CSP frames the microsandbox VNC host", () => {
  const policy = contentSecurityPolicy({
    dev: false,
    httpsSite: true,
    origin: "https://kompyutah.example",
    extraFrameSrc: microsandboxFrameSources("desktop.internal"),
  })
  assert.match(policy, /frame-src[^;]*https:\/\/desktop\.internal:\*/)
  const headers = securityHeaders(
    {
      BETTER_AUTH_URL: "https://kompyutah.example",
      MICROSANDBOX_VNC_HOST: "desktop.internal",
    },
    "production"
  )
  const csp = headers.find((header) => header.key === "Content-Security-Policy")
  assert.match(csp?.value ?? "", /https:\/\/desktop\.internal:\*/)
})
