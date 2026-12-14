import assert from "node:assert/strict"
import test from "node:test"

import { Sandbox, SandboxNotFoundError } from "microsandbox"

import type * as RuntimeModule from "./microsandbox"

const { createMicrosandboxRuntime, boundVncPort } = (await import(
  new URL("./microsandbox.ts", import.meta.url).href
)) as typeof RuntimeModule

type Row = {
  name: string
  port: number
  bind: string
  status: string
  listening: boolean
  modifies: unknown[]
}

const original = {
  get: Sandbox.get,
  listWith: Sandbox.listWith,
  builder: Sandbox.builder,
  startDetached: Sandbox.startDetached,
}

function install(world: Map<string, Row>) {
  const handleFor = (row: Row) => ({
    name: row.name,
    async status() {
      return row.status
    },
    async config() {
      return {
        portsTcp: [{ hostPort: row.port, guestPort: 6080, hostBind: row.bind }],
      }
    },
    async modify(options: {
      ports?: Array<{ hostPort: number; hostBind: string }>
    }) {
      row.modifies.push(options)
      const next = options.ports?.[0]
      if (next) {
        row.port = next.hostPort
        row.bind = next.hostBind
      }
    },
    async detach() {},
    async resume() {
      row.status = "running"
      row.listening = true
    },
    async execWith() {
      return { stdout: () => "up\n", stderr: () => "", code: 0 }
    },
    fs() {
      return {
        async readToString() {
          return "contents"
        },
        async write() {},
        async read() {
          return Buffer.from("png")
        },
      }
    },
  })

  Sandbox.get = async (name: string) => {
    const row = world.get(name)
    if (!row) throw new SandboxNotFoundError(name)
    return handleFor(row) as unknown as Awaited<ReturnType<typeof original.get>>
  }
  Sandbox.listWith = async () =>
    ({
      sandboxes: [...world.values()].map(
        (row) =>
          handleFor(row) as unknown as Awaited<ReturnType<typeof original.get>>
      ),
      nextCursor: undefined,
    }) as Awaited<ReturnType<typeof original.listWith>>
  Sandbox.startDetached = async (name: string) => {
    const row = world.get(name)
    if (!row) throw new SandboxNotFoundError(name)
    row.status = "running"
    row.listening = true
    return handleFor(row) as unknown as Awaited<
      ReturnType<typeof original.startDetached>
    >
  }
  Sandbox.builder = ((name: string) => {
    const chosen = { port: 0, bind: "" }
    const builder = {
      image() {
        return builder
      },
      cpus() {
        return builder
      },
      memory() {
        return builder
      },
      rootDisk() {
        return builder
      },
      portBind(bind: string, port: number) {
        chosen.bind = bind
        chosen.port = port
        return builder
      },
      detached() {
        return builder
      },
      pullPolicy() {
        return builder
      },
      async connectOrCreate() {
        const row: Row = {
          name,
          port: chosen.port,
          bind: chosen.bind,
          status: "running",
          listening: true,
          modifies: [],
        }
        world.set(name, row)
        return handleFor(row)
      },
    }
    return builder
  }) as unknown as typeof Sandbox.builder
}

function restore() {
  Sandbox.get = original.get
  Sandbox.listWith = original.listWith
  Sandbox.builder = original.builder
  Sandbox.startDetached = original.startDetached
}

function runtime(world: Map<string, Row>) {
  return createMicrosandboxRuntime({
    image: "desktop:local",
    memoryMib: 512,
    cpus: 1,
    vncHost: "host-agent",
    vncBind: "0.0.0.0",
    probeVncPort: async (port) =>
      ![...world.values()].some((row) => row.listening && row.port === port),
  })
}

function stopped(
  world: Map<string, Row>,
  name: string,
  port: number,
  bind: string
): Row {
  const row: Row = {
    name,
    port,
    bind,
    status: "stopped",
    listening: false,
    modifies: [],
  }
  world.set(name, row)
  return row
}

test("a running legacy sandbox is not rebound by later calls", async () => {
  const world = new Map<string, Row>()
  const row = stopped(world, "desk-desktop-a", 20_000, "127.0.0.1")
  row.status = "running"
  row.listening = true
  install(world)
  try {
    const guest = runtime(world)
    await guest.run("desk-desktop-a", "true", { desktopId: "desktop-a" })
    await guest.readFile("desk-desktop-a", "/tmp/a", "desktop-a")
    await guest.writeFile("desk-desktop-a", "/tmp/a", "x", "desktop-a")
    await guest.screenshot("desk-desktop-a", "desktop-a")
    await guest.run("desk-desktop-a", "true", { desktopId: "desktop-a" })
    const reported = await guest.create({
      templateId: "desktop:local",
      userId: "desktop-a",
    })
    assert.equal(row.modifies.length, 0)
    assert.equal(row.port, 20_000)
    assert.equal(row.bind, "127.0.0.1")
    assert.equal(reported.vncPort, 20_000)
    assert.equal(await boundVncPort("desk-desktop-a"), 20_000)
  } finally {
    restore()
  }
})

test("creating a sandbox keeps the port it was allocated", async () => {
  const world = new Map<string, Row>()
  install(world)
  try {
    const guest = runtime(world)
    const created = await guest.create({
      templateId: "desktop:local",
      userId: "desktop-new",
    })
    const row = world.get("desk-desktop-new")
    assert.ok(row)
    assert.equal(row.modifies.length, 0)
    assert.equal(created.vncPort, row.port)
    const again = await guest.create({
      templateId: "desktop:local",
      userId: "desktop-new",
    })
    assert.equal(again.vncPort, created.vncPort)
    assert.equal(row.modifies.length, 0)
    assert.equal(row.port, created.vncPort)
  } finally {
    restore()
  }
})

test("a stopped legacy sandbox is rebound when it starts", async () => {
  const world = new Map<string, Row>()
  const row = stopped(world, "desk-legacy", 20_011, "127.0.0.1")
  install(world)
  try {
    const guest = runtime(world)
    const started = await guest.resume("desk-legacy", undefined, "legacy")
    assert.equal(row.modifies.length, 1)
    const call = row.modifies[0] as {
      policy: string
      ports: Array<{ hostPort: number; hostBind: string; guestPort: number }>
    }
    assert.equal(call.policy, "next_start")
    assert.equal(call.ports[0]?.hostBind, "0.0.0.0")
    assert.equal(call.ports[0]?.hostPort, 20_011)
    assert.equal(call.ports[0]?.guestPort, 6080)
    assert.equal(started.vncPort, 20_011)
    assert.equal(row.bind, "0.0.0.0")
    assert.equal(row.status, "running")
  } finally {
    restore()
  }
})

test("two stopped sandboxes that share a port start on different ports", async () => {
  const world = new Map<string, Row>()
  stopped(world, "desk-a", 20_883, "127.0.0.1")
  stopped(world, "desk-b", 20_883, "127.0.0.1")
  install(world)
  try {
    const guest = runtime(world)
    const first = await guest.resume("desk-a", undefined, "a")
    const second = await guest.resume("desk-b", undefined, "b")
    assert.notEqual(first.vncPort, second.vncPort)
    assert.equal(world.get("desk-a")?.bind, "0.0.0.0")
    assert.equal(world.get("desk-b")?.bind, "0.0.0.0")
    assert.equal(world.get("desk-a")?.modifies.length, 1)
    assert.equal(world.get("desk-b")?.modifies.length, 1)
  } finally {
    restore()
  }
})
