import assert from "node:assert/strict"
import test from "node:test"

import type * as AddressModule from "./address"

const {
  allocateMicrosandboxVncPort,
  microsandboxName,
  microsandboxRestoreName,
  microsandboxVncPort,
  publishedVncHostPort,
  microsandboxVncUrl,
  VNC_PORT_MAX,
  VNC_PORT_MIN,
} = (await import(
  new URL("./address.ts", import.meta.url).href
)) as typeof AddressModule

test("microsandboxName keeps a stable dns-safe name", () => {
  assert.equal(microsandboxName("User_1"), "desk-user-1")
  assert.equal(microsandboxName("***"), "desk-default")
  assert.equal(microsandboxName("User_1"), microsandboxName("user_1"))
})

test("microsandboxVncPort stays in the published range for one name", () => {
  const port = microsandboxVncPort("desk-user-1")
  assert.equal(port, microsandboxVncPort("desk-user-1"))
  assert.ok(port >= 20_000)
  assert.ok(port < 21_000)
})

test("allocateMicrosandboxVncPort skips a stored port and a bind that fails", async () => {
  const probed: number[] = []
  const port = await allocateMicrosandboxVncPort({
    usedPorts: [VNC_PORT_MIN, null],
    probe: async (candidate) => {
      probed.push(candidate)
      return candidate !== VNC_PORT_MIN + 1
    },
  })
  assert.equal(port, VNC_PORT_MIN + 2)
  assert.deepEqual(probed, [VNC_PORT_MIN + 1, VNC_PORT_MIN + 2])
  assert.ok(port <= VNC_PORT_MAX)
})

test("microsandboxRestoreName stays inside the 128 byte sandbox name limit", () => {
  const now = 1_763_000_000_000
  const name = microsandboxRestoreName("User_1", now)
  assert.equal(name, `desk-user-1-r${now}`)
  assert.ok(name.length <= 128)
  assert.notEqual(name, microsandboxName("User_1"))
  const long = microsandboxRestoreName("u".repeat(200), now)
  assert.ok(Buffer.byteLength(long) <= 128)
  assert.ok(long.endsWith(`-r${now}`))
})

test("publishedVncHostPort reads the host port bound to guest 6080", () => {
  assert.equal(
    publishedVncHostPort({
      portsTcp: [{ hostPort: 20011, guestPort: 6080 }],
    }),
    20011
  )
  assert.equal(
    publishedVncHostPort({
      spec: { ports: [{ host: 20042, guest: 6080 }] },
    }),
    20042
  )
  assert.equal(
    publishedVncHostPort({
      ports_tcp: [{ host_port: 20021, guest_port: 6080 }],
    }),
    20021
  )
  assert.equal(publishedVncHostPort({ portsTcp: [] }), null)
})

test("microsandboxVncUrl uses a stored port and falls back to the hash", () => {
  const name = "desk-user-1"
  assert.equal(
    microsandboxVncUrl(name, "127.0.0.1", { port: 20042 }),
    "http://127.0.0.1:20042/vnc.html?autoconnect=true&resize=scale"
  )
  assert.equal(
    microsandboxVncUrl(name, "127.0.0.1"),
    `http://127.0.0.1:${microsandboxVncPort(name)}/vnc.html?autoconnect=true&resize=scale`
  )
})

test("microsandboxVncUrl points at noVNC on that port", () => {
  const name = "desk-user-1"
  const port = microsandboxVncPort(name)
  assert.equal(
    microsandboxVncUrl(name, "127.0.0.1"),
    `http://127.0.0.1:${port}/vnc.html?autoconnect=true&resize=scale`
  )
  assert.equal(
    microsandboxVncUrl(name, "127.0.0.1", { viewOnly: true }),
    `http://127.0.0.1:${port}/vnc.html?autoconnect=true&resize=scale&view_only=true`
  )
})

test("the wildcard tunnel port is skipped even if a probe would allow it", async () => {
  const port = await allocateMicrosandboxVncPort({
    usedPorts: Array.from({ length: 241 }, (_, i) => 20000 + i),
    probe: async (candidate) => {
      assert.notEqual(candidate, 20241)
      return true
    },
  })
  assert.equal(port, 20242)
})
