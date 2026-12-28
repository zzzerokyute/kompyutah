import "../test/direct-sdk.mjs"
import assert from "node:assert/strict"
import test from "node:test"

import { Sandbox, SandboxNotFoundError } from "microsandbox"

import { microsandboxName } from "./address"
import { answerMicrosandbox } from "../../../apps/host-agent/src/microsandbox"

process.env.MICROSANDBOX_IMAGE = "desktop:local"
process.env.MICROSANDBOX_VNC_BIND = "0.0.0.0"
process.env.MICROSANDBOX_VNC_HOST = "host-agent"

type Row = {
  name: string
  port: number
  bind: string
  status: string
}

const original = {
  get: Sandbox.get,
  listWith: Sandbox.listWith,
  builder: Sandbox.builder,
  startDetached: Sandbox.startDetached,
}

const builds: string[] = []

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
      portsRemove?: Array<{ hostPort: number; hostBind?: string }>
    }) {
      const current = [
        {
          hostPort: row.port,
          hostBind: row.bind,
          guestPort: 6080,
          protocol: "tcp",
        },
      ]
      const removed = current.filter(
        (mapping) =>
          !options.portsRemove?.some(
            (endpoint) =>
              endpoint.hostPort === mapping.hostPort &&
              (endpoint.hostBind === undefined ||
                endpoint.hostBind === mapping.hostBind)
          )
      )
      const published = [...removed]
      for (const add of options.ports ?? []) {
        const overlaps = published.some(
          (mapping) =>
            mapping.hostPort === add.hostPort && mapping.guestPort === 6080
        )
        if (overlaps) {
          throw new Error(
            `cannot apply modification: published port ${add.hostBind}:${add.hostPort}:6080/tcp overlaps another mapping`
          )
        }
        published.push({
          hostPort: add.hostPort,
          hostBind: add.hostBind,
          guestPort: 6080,
          protocol: "tcp",
        })
      }
      const vnc = published.find((mapping) => mapping.guestPort === 6080)
      if (vnc) {
        row.port = vnc.hostPort
        row.bind = vnc.hostBind
      }
    },
    async detach() {},
    async resume() {
      row.status = "running"
    },
    async execWith() {
      return { stdout: () => "up\n", stderr: () => "", code: 0 }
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
    return handleFor(row) as unknown as Awaited<
      ReturnType<typeof original.startDetached>
    >
  }
  Sandbox.builder = ((name: string) => {
    builds.push(name)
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
      workdir() {
        return builder
      },
      volume() {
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
        }
        world.set(name, row)
        return handleFor(row)
      },
    }
    return builder
  }) as unknown as typeof Sandbox.builder
}

test("ensure-running resumes a legacy desk-<userId> sandbox", async () => {
  const legacy = "desk-6lyzutytm5gtufc00pj0r7ho8dsriqjz"
  const desktopId = "desktop-new-id"
  const world = new Map<string, Row>([
    [
      legacy,
      { name: legacy, port: 20_779, bind: "127.0.0.1", status: "stopped" },
    ],
  ])
  builds.length = 0
  install(world)
  const reply = await answerMicrosandbox({
    commandId: "cmd-legacy",
    desktopId,
    sandboxId: legacy,
    action: "ensure-running",
  })
  assert.equal(reply.sandboxId, legacy)
  assert.equal(reply.phase, "running")
  assert.equal(reply.vncPort, 20_779)
  assert.deepEqual(builds, [])
  assert.equal(world.get(legacy)?.bind, "0.0.0.0")
  assert.equal(world.has(microsandboxName(desktopId)), false)
})

test("a stored sandbox with no disk and no catalog becomes a fresh desktop under that name", async () => {
  const legacy = "desk-6lyzutytm5gtufc00pj0r7ho8dsriqjz"
  const world = new Map<string, Row>()
  builds.length = 0
  install(world)
  const lines: string[] = []
  const original = console.log
  console.log = (line: unknown) => {
    lines.push(String(line))
  }
  try {
    const reply = await answerMicrosandbox({
      commandId: "cmd-missing",
      desktopId: "desktop-new-id",
      sandboxId: legacy,
      action: "ensure-running",
    })
    assert.equal(reply.sandboxId, legacy)
    assert.equal(reply.phase, "running")
    assert.equal(world.has(microsandboxName("desktop-new-id")), false)
    assert.match(lines.join("\n"), /DESKTOP_FRESH_DISK/)
    assert.match(lines.join("\n"), /no-data/)
  } finally {
    console.log = original
  }
})

test("a new desktop is created as desk-<desktopId>", async () => {
  const desktopId = "desktop-brand-new"
  const world = new Map<string, Row>()
  builds.length = 0
  install(world)
  const reply = await answerMicrosandbox({
    commandId: "cmd-new",
    desktopId,
    action: "ensure-running",
  })
  const expected = microsandboxName(desktopId)
  assert.equal(reply.sandboxId, expected)
  assert.equal(reply.phase, "running")
  assert.deepEqual(builds, [expected])
  assert.equal(world.get(expected)?.bind, "0.0.0.0")
})

test("shell uses the stored sandbox name", async () => {
  const legacy = "desk-6lyzutytm5gtufc00pj0r7ho8dsriqjz"
  const world = new Map<string, Row>([
    [
      legacy,
      { name: legacy, port: 20_779, bind: "0.0.0.0", status: "running" },
    ],
  ])
  builds.length = 0
  install(world)
  const shell = await answerMicrosandbox({
    commandId: "cmd-shell",
    desktopId: "desktop-new-id",
    sandboxId: legacy,
    action: "shell",
    command: "echo marker",
  })
  assert.equal(shell.sandboxId, legacy)
  assert.match(shell.stdout ?? "", /up/)
  assert.deepEqual(builds, [])
  assert.equal(world.has(microsandboxName("desktop-new-id")), false)
})

test.after(() => {
  Sandbox.get = original.get
  Sandbox.listWith = original.listWith
  Sandbox.builder = original.builder
  Sandbox.startDetached = original.startDetached
})
