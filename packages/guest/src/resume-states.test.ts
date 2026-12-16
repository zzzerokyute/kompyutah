import assert from "node:assert/strict"
import test from "node:test"

import { Sandbox, SandboxNotFoundError } from "microsandbox"

import { answerMicrosandbox } from "../../../apps/host-agent/src/microsandbox"
import { setDiskLayoutForTests, type DiskState } from "./recover-disk"

process.env.MICROSANDBOX_IMAGE = "desktop:local"
process.env.MICROSANDBOX_VNC_BIND = "127.0.0.1"
process.env.MICROSANDBOX_VNC_HOST = "127.0.0.1"

type Row = {
  name: string
  port: number
  bind: string
  status: string
  marker: string
  removed: boolean
}

const original = {
  get: Sandbox.get,
  listWith: Sandbox.listWith,
  builder: Sandbox.builder,
  startDetached: Sandbox.startDetached,
  remove: Sandbox.remove,
}

function install(
  world: Map<string, Row>,
  calls: { remove: number; restart: number; start: number }
) {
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
    async modify() {},
    async requestStop() {
      row.status = "stopped"
    },
    async stopWithTimeout() {
      row.status = "stopped"
    },
    async killWithTimeout() {
      row.status = "stopped"
    },
    async detach() {},
    async resume() {
      row.status = "running"
    },
    async restart() {
      calls.restart += 1
      row.status = "running"
      return handleFor(row)
    },
    async execWith() {
      return {
        stdout: () => `up\n${row.marker}\n`,
        stderr: () => "",
        code: 0,
      }
    },
    async execDetachedWith() {},
  })

  Sandbox.get = (async (name: string) => {
    const row = world.get(name)
    if (!row || row.removed) throw new SandboxNotFoundError(name)
    return handleFor(row)
  }) as unknown as typeof Sandbox.get
  Sandbox.listWith = (async () => ({
    sandboxes: [...world.values()]
      .filter((row) => !row.removed)
      .map((row) => handleFor(row)),
    nextCursor: undefined,
  })) as unknown as typeof Sandbox.listWith
  Sandbox.startDetached = (async (name: string) => {
    calls.start += 1
    const row = world.get(name)
    if (!row || row.removed) throw new SandboxNotFoundError(name)
    if (row.status === "crashed") {
      throw new Error("startDetached refuses a crashed sandbox")
    }
    row.status = "running"
    return handleFor(row)
  }) as unknown as typeof Sandbox.startDetached
  Sandbox.remove = (async (name: string) => {
    calls.remove += 1
    const row = world.get(name)
    if (row) {
      row.removed = true
      row.marker = ""
    }
  }) as typeof Sandbox.remove
  Sandbox.builder = ((name: string) => {
    const chosen = { port: 20_010, bind: "127.0.0.1" }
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
        const existing = world.get(name)
        if (existing && !existing.removed) return handleFor(existing)
        const row: Row = {
          name,
          port: chosen.port,
          bind: chosen.bind,
          status: "running",
          marker: "",
          removed: false,
        }
        world.set(name, row)
        return handleFor(row)
      },
    }
    return builder
  }) as unknown as typeof Sandbox.builder
}

test("crashed, stopped, and paused sandboxes resume on the same marker", async () => {
  const calls = { remove: 0, restart: 0, start: 0 }
  const world = new Map<string, Row>()
  install(world, calls)
  for (const status of ["crashed", "stopped", "paused"] as const) {
    world.set(`desk-${status}`, {
      name: `desk-${status}`,
      port: 20_100,
      bind: "127.0.0.1",
      status,
      marker: "survived",
      removed: false,
    })
    const reply = await answerMicrosandbox({
      commandId: `cmd-${status}`,
      desktopId: `desktop-${status}`,
      sandboxId: `desk-${status}`,
      action: "ensure-running",
    })
    assert.equal(reply.phase, "running")
    assert.equal(reply.sandboxId, `desk-${status}`)
    const shell = await answerMicrosandbox({
      commandId: `shell-${status}`,
      desktopId: `desktop-${status}`,
      sandboxId: `desk-${status}`,
      action: "shell",
      command: "cat /home/marker",
    })
    assert.match(shell.stdout ?? "", /survived/)
    assert.equal(world.get(`desk-${status}`)?.removed, false)
  }
  assert.equal(calls.restart, 1)
  assert.equal(calls.remove, 0)
  assert.ok(calls.start >= 1)
})

test("a missing catalog with a disk reattaches and stop does not delete it", async () => {
  const name = "desk-orphan"
  const calls = { remove: 0, restart: 0, start: 0 }
  const world = new Map<string, Row>()
  install(world, calls)
  let disk: DiskState = "user-data"
  const held = { marker: "survived" }
  setDiskLayoutForTests({
    async readState() {
      return disk
    },
    async park() {
      disk = "hold"
    },
    async restore() {
      const row = world.get(name)
      if (row) row.marker = held.marker
      disk = "user-data"
    },
    async dropHold() {
      if (disk === "hold") disk = "user-data"
    },
    async unpark() {
      disk = "user-data"
    },
  })
  try {
    const lines: string[] = []
    const log = console.log
    console.log = (line: unknown) => {
      lines.push(String(line))
    }
    try {
      const reply = await answerMicrosandbox({
        commandId: "cmd-orphan",
        desktopId: "desktop-orphan",
        sandboxId: name,
        action: "ensure-running",
      })
      assert.equal(reply.sandboxId, name)
      assert.equal(reply.phase, "running")
      assert.match(lines.join("\n"), /DESKTOP_DISK_REATTACHED/)
      assert.equal(world.get(name)?.marker, "survived")
      assert.equal(calls.remove, 0)
      const stopped = await answerMicrosandbox({
        commandId: "cmd-stop",
        desktopId: "desktop-orphan",
        sandboxId: name,
        action: "ensure-stopped",
      })
      assert.equal(stopped.phase, "stopped")
      assert.equal(stopped.sandboxId, name)
      assert.equal(world.get(name)?.removed, false)
      assert.equal(world.get(name)?.marker, "survived")
      assert.equal(calls.remove, 0)
    } finally {
      console.log = log
    }
  } finally {
    setDiskLayoutForTests(null)
  }
})

test.after(() => {
  setDiskLayoutForTests(null)
  Sandbox.get = original.get
  Sandbox.listWith = original.listWith
  Sandbox.builder = original.builder
  Sandbox.startDetached = original.startDetached
  Sandbox.remove = original.remove
})
