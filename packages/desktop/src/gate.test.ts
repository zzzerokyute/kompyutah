import assert from "node:assert/strict"
import test from "node:test"

import type * as AddressModule from "./vnc-port"
import type * as GateModule from "./gate"

const { decideVncProxy } = (await import(
  new URL("./gate.ts", import.meta.url).href
)) as typeof GateModule
const { microsandboxVncPort } = (await import(
  new URL("./vnc-port.ts", import.meta.url).href
)) as typeof AddressModule

const ownerDesktop = {
  userId: "user-a",
  sandboxId: "desk-user-a",
  status: "running",
  vncHost: "host-a",
}

test("missing session is 401 even when a desktop row exists", () => {
  const decision = decideVncProxy({
    allowedHosts: ["host-a"],
    sessionUserId: null,
    desktop: ownerDesktop,
    stream: { ok: false, status: 403, code: "FORBIDDEN", message: "no" },
  })
  assert.deepEqual(decision, {
    ok: false,
    status: 401,
    code: "UNAUTHORIZED",
    message: "Authentication required",
  })
})

test("another user's desktop is rejected with the stream status", () => {
  const decision = decideVncProxy({
    allowedHosts: ["host-a"],
    sessionUserId: "user-b",
    desktop: ownerDesktop,
    stream: {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "Access denied for this desktop stream.",
    },
  })
  assert.equal(decision.ok, false)
  if (decision.ok) return
  assert.equal(decision.status, 403)
  assert.equal(decision.code, "FORBIDDEN")
})

test("the owner of a running desktop is allowed on the sandbox port", () => {
  const decision = decideVncProxy({
    allowedHosts: ["host-a"],
    sessionUserId: "user-a",
    desktop: ownerDesktop,
    stream: { ok: true },
  })
  assert.deepEqual(decision, {
    ok: true,
    sandboxId: "desk-user-a",
    upstreamPort: microsandboxVncPort("desk-user-a"),
    desktopId: "",
    inputControl: false,
    vncHost: "host-a",
  })
})

test("a stored vnc port is used and the hashed port is only the fallback", () => {
  const stored = decideVncProxy({
    allowedHosts: ["host-a"],
    sessionUserId: "user-a",
    desktop: { ...ownerDesktop, id: "row-1", vncPort: 20444 },
    inputControl: true,
    stream: { ok: true },
  })
  assert.deepEqual(stored, {
    ok: true,
    sandboxId: "desk-user-a",
    upstreamPort: 20444,
    desktopId: "row-1",
    inputControl: true,
    vncHost: "host-a",
  })
  assert.notEqual(20444, microsandboxVncPort("desk-user-a"))
})

test("a row with no vnc host is refused", () => {
  const decision = decideVncProxy({
    allowedHosts: ["host-a"],
    sessionUserId: "user-a",
    desktop: { ...ownerDesktop, vncHost: "  " },
    stream: { ok: true },
  })
  assert.equal(decision.ok, false)
  if (decision.ok) return
  assert.equal(decision.status, 409)
  assert.equal(decision.code, "DESKTOP_HOST_UNKNOWN")
})

test("even an owner cannot select an unapproved host or service", () => {
  for (const [vncHost, vncPort] of [
    ["127.0.0.1", 20000],
    ["169.254.169.254", 20000],
    ["192.168.1.1", 20001],
    ["host-a@localhost", 20000],
    ["host-a", 22],
    ["host-a", 20241],
    ["host-a", 21000],
    ["host-a", 20000.5],
    ["host-a", NaN],
  ] as const) {
    const decision = decideVncProxy({
      allowedHosts: ["host-a"],
      sessionUserId: "user-a",
      desktop: { ...ownerDesktop, vncHost, vncPort },
      stream: { ok: true },
    })
    assert.equal(decision.ok, false)
    if (!decision.ok) assert.equal(decision.code, "VNC_TARGET_DENIED")
  }
})
