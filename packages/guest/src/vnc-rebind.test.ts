import assert from "node:assert/strict"
import test from "node:test"

import type * as AddressModule from "./address"

const {
  allocateMicrosandboxVncPort,
  planVncPublish,
  vncRebindCall,
  vncRebindLog,
} = (await import(
  new URL("./address.ts", import.meta.url).href
)) as typeof AddressModule

const configuredBind = "0.0.0.0"

test("a legacy loopback publish is rebound onto the configured address", async () => {
  const plan = await planVncPublish({
    storedPort: 20_000,
    storedBind: "127.0.0.1",
    configuredBind,
    heldByOthers: [],
    portBusy: false,
    allocate: async () => {
      throw new Error("the stored port is free")
    },
  })
  assert.deepEqual(plan, { port: 20_000, bind: configuredBind, rebind: true })
  assert.deepEqual(
    vncRebindCall({
      nextPort: plan.port,
      nextBind: plan.bind,
      previous: { port: 20_000, bind: "127.0.0.1" },
    }),
    {
      ports: [
        {
          hostPort: 20_000,
          guestPort: 6080,
          hostBind: configuredBind,
          protocol: "tcp",
        },
      ],
      portsRemove: [
        { hostPort: 20_000, hostBind: "127.0.0.1", protocol: "tcp" },
      ],
    }
  )
})

test("a publish that already uses the configured address is left alone", async () => {
  const plan = await planVncPublish({
    storedPort: 20_000,
    storedBind: configuredBind,
    configuredBind,
    heldByOthers: [],
    portBusy: false,
    allocate: async () => 20_999,
  })
  assert.equal(plan.rebind, false)
  assert.equal(plan.port, 20_000)
  assert.equal(
    vncRebindCall({
      nextPort: plan.port,
      nextBind: plan.bind,
      previous: { port: 20_000, bind: configuredBind },
    }),
    null
  )
})

test("two sandboxes that share a stored port resume on different ports", async () => {
  const rows = [
    { name: "desk-a", port: 20_883, bind: "127.0.0.1" },
    { name: "desk-b", port: 20_883, bind: "127.0.0.1" },
  ]
  async function resume(name: string): Promise<number> {
    const self = rows.find((row) => row.name === name)
    if (!self) throw new Error(`missing ${name}`)
    const plan = await planVncPublish({
      storedPort: self.port,
      storedBind: self.bind,
      configuredBind,
      heldByOthers: rows
        .filter((row) => row.name !== name)
        .map((row) => row.port),
      portBusy: false,
      allocate: (usedPorts) =>
        allocateMicrosandboxVncPort({
          usedPorts,
          probe: async () => true,
        }),
    })
    const call = vncRebindCall({
      nextPort: plan.port,
      nextBind: plan.bind,
      previous: { port: self.port, bind: self.bind },
    })
    assert.ok(call)
    assert.equal(call.ports[0]?.hostBind, configuredBind)
    self.port = plan.port
    self.bind = plan.bind
    return plan.port
  }
  const first = await resume("desk-a")
  const second = await resume("desk-b")
  assert.notEqual(first, second)
  assert.equal(rows[0]?.bind, configuredBind)
  assert.equal(rows[1]?.bind, configuredBind)
  const logged = JSON.parse(
    vncRebindLog({
      desktopId: "desktop-a",
      sandboxId: "desk-a",
      vncPort: first,
      fromPort: 20_883,
      fromBind: "127.0.0.1",
    })
  ) as { code: string; desktopId: string; vncPort: number }
  assert.equal(logged.code, "MSB_VNC_REBIND")
  assert.equal(logged.desktopId, "desktop-a")
  assert.equal(logged.vncPort, first)
})
