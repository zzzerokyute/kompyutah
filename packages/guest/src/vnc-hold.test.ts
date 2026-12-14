import assert from "node:assert/strict"
import test from "node:test"

import type * as AddressModule from "./address"

const {
  allocateMicrosandboxVncPort,
  collectUsedVncPorts,
  microsandboxName,
  microsandboxVncPort,
  vncPortConflict,
  VncPortInUseError,
} = (await import(
  new URL("./address.ts", import.meta.url).href
)) as typeof AddressModule

test("paused, stopped, and crashed sandbox ports are left unused", async () => {
  const used = await collectUsedVncPorts(async (cursor) => {
    if (cursor === undefined) {
      return {
        sandboxes: [
          {
            name: "desk-paused",
            config: { portsTcp: [{ hostPort: 20000, guestPort: 6080 }] },
          },
          {
            name: "desk-stopped",
            config: { portsTcp: [{ hostPort: 20001, guestPort: 6080 }] },
          },
        ],
        nextCursor: "next",
      }
    }
    return {
      sandboxes: [
        {
          name: "desk-crashed",
          config: { portsTcp: [{ hostPort: 20002, guestPort: 6080 }] },
        },
      ],
    }
  })
  const port = await allocateMicrosandboxVncPort({
    usedPorts: used,
    probe: async () => true,
  })
  assert.equal(port, 20003)
})

test("pausing one desktop does not give its port to the next desktop", async () => {
  type Row = {
    name: string
    port: number
    listening: boolean
  }
  const rows: Row[] = []
  const usedPorts = () =>
    collectUsedVncPorts(async () => ({
      sandboxes: rows.map((row) => ({
        name: row.name,
        config: { portsTcp: [{ hostPort: row.port, guestPort: 6080 }] },
      })),
    }))

  async function create(userId: string): Promise<number> {
    const name = microsandboxName(userId)
    const port = await allocateMicrosandboxVncPort({
      usedPorts: await usedPorts(),
      probe: async (candidate) =>
        !rows.some((row) => row.listening && row.port === candidate),
    })
    rows.push({ name, port, listening: true })
    return port
  }

  function pause(userId: string): void {
    const row = rows.find((item) => item.name === microsandboxName(userId))
    if (!row) throw new Error(`missing ${userId}`)
    row.listening = false
  }

  function resume(userId: string): number {
    const row = rows.find((item) => item.name === microsandboxName(userId))
    if (!row) throw new Error(`missing ${userId}`)
    const taken = rows.some(
      (other) => other !== row && other.listening && other.port === row.port
    )
    if (taken) throw new VncPortInUseError(row.name, row.port)
    row.listening = true
    return row.port
  }

  const portA = await create("desktop-a")
  pause("desktop-a")
  const portB = await create("desktop-b")
  const resumed = resume("desktop-a")
  assert.equal(portA, 20_000)
  assert.equal(portB, 20_001)
  assert.equal(resumed, portA)
})

test("legacy name-hash VNC ports stay reserved", async () => {
  const legacyName = "desk-legacy-user"
  const hashed = microsandboxVncPort(legacyName)
  const unreadName = "desk-unreadable"
  const unread = microsandboxVncPort(unreadName)
  const used = await collectUsedVncPorts(async () => ({
    sandboxes: [
      {
        name: legacyName,
        config: { portsTcp: [{ hostPort: hashed, guestPort: 6080 }] },
      },
      { name: unreadName, config: {} },
    ],
  }))
  assert.ok(used.includes(hashed))
  assert.ok(used.includes(unread))
  const port = await allocateMicrosandboxVncPort({
    usedPorts: used,
    probe: async () => true,
  })
  assert.notEqual(port, hashed)
  assert.notEqual(port, unread)
})

test("a failed port publish is MSB_VNC_PORT_IN_USE", () => {
  const conflict = vncPortConflict(
    "desk-desktop-a",
    20_000,
    new Error(
      "failed to publish TCP port 0.0.0.0:20000: Address already in use"
    )
  )
  assert.ok(conflict)
  assert.equal(conflict.code, "MSB_VNC_PORT_IN_USE")
  assert.equal(conflict.status, 409)
  assert.equal(conflict.vncPort, 20_000)
  assert.equal(conflict.sandboxId, "desk-desktop-a")
  assert.equal(
    vncPortConflict("desk-desktop-a", 20_000, new Error("image missing")),
    null
  )
})
