import assert from "node:assert/strict"
import test from "node:test"

import type * as HeadersModule from "./security-headers"

const {
  contentSecurityPolicy,
  microsandboxFrameSources,
  securityHeaders,
  vncDocumentContentSecurityPolicy,
} = (await import(
  new URL("./security-headers.ts", import.meta.url).href
)) as typeof HeadersModule

test("microsandboxFrameSources allows a direct host and skips loopback", () => {
  assert.deepEqual(microsandboxFrameSources("desktop.internal"), [
    "http://desktop.internal:*",
    "https://desktop.internal:*",
  ])
  assert.deepEqual(microsandboxFrameSources("127.0.0.1"), [])
  assert.deepEqual(microsandboxFrameSources("localhost"), [])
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

test("loopback VNC host does not widen production frame-src", () => {
  const headers = securityHeaders(
    {
      BETTER_AUTH_URL: "https://kompyutah.example",
      MICROSANDBOX_VNC_HOST: "127.0.0.1",
    },
    "production"
  )
  const csp = headers.find((header) => header.key === "Content-Security-Policy")
  assert.doesNotMatch(csp?.value ?? "", /127\.0\.0\.1/)
})

test("the proxied noVNC document can be framed by this origin", () => {
  const policy = vncDocumentContentSecurityPolicy(
    "https://nightly.kompyutah.com"
  )
  assert.match(policy, /frame-ancestors 'self'/)
  assert.match(
    policy,
    /connect-src 'self' wss:\/\/nightly\.kompyutah\.com(?:;|$)/
  )
  assert.match(
    policy,
    /script-src 'self' 'sha256-\/9PPJp0RDtPobChVxkPiMU\+aOqJaic\/KxxORSdYVFHE='(?:;|$)/
  )
  assert.doesNotMatch(policy, /script-src[^;]*unsafe-inline/)
  assert.match(policy, /style-src 'self'(?:;|$)/)
  assert.doesNotMatch(policy, /style-src[^;]*unsafe-inline/)
  assert.match(policy, /img-src 'self' blob: data:(?:;|$)/)
  assert.match(policy, /font-src 'self'(?:;|$)/)
  assert.match(policy, /default-src 'self'(?:;|$)/)
  assert.doesNotMatch(policy, /frame-ancestors 'none'/)
})

test("an http noVNC page allows ws on that host only", () => {
  const policy = vncDocumentContentSecurityPolicy("http://127.0.0.1:3000")
  assert.match(policy, /connect-src 'self' ws:\/\/127\.0\.0\.1:3000(?:;|$)/)
  assert.doesNotMatch(policy, /wss:/)
})

test("the app CSP stays strict and does not carry the noVNC script hash", () => {
  const policy = contentSecurityPolicy({
    dev: false,
    httpsSite: true,
    origin: "https://nightly.kompyutah.com",
  })
  assert.match(policy, /script-src 'self' 'unsafe-inline'/)
  assert.match(policy, /connect-src 'self' https:\/\/nightly\.kompyutah\.com/)
  assert.match(policy, /frame-ancestors 'none'/)
  assert.doesNotMatch(policy, /sha256-/)
  assert.doesNotMatch(policy, /wss:/)
})
