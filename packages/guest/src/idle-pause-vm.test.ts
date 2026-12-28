import "../test/direct-sdk.mjs"
import assert from "node:assert/strict"
import test from "node:test"

import { Sandbox, SandboxNotFoundError } from "microsandbox"

import { pauseIdleDesktop } from "../../../apps/scheduler/src/idle-pause"
import { answerMicrosandbox } from "../../../apps/host-agent/src/microsandbox"

process.env.MICROSANDBOX_IMAGE = "desktop:local"
process.env.MICROSANDBOX_VNC_BIND = "0.0.0.0"
process.env.HOST_AGENT_RUNTIME = "microsandbox"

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

function install(world: Map<string, Row>) {
  const handleFor = (row: Row) => ({
    name: row.name,
    async status() {
      return row.status
    },
    async config() {
      return {
        portsTcp: [
          { hostPort: row.port, guestPort: 6080, hostBind: row.bind },
        ],
      }
    },
    async modify() {},
    async requestStop() {
      row.status = "stopped"
    },
    async stopWithTimeout() {
      row.status = "stopped"
    },
    async detach() {},
    async resume() {
      row.status = "running"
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

  Sandbox.get = async (name: string) => {
    const row = world.get(name)
    if (!row || row.removed) throw new SandboxNotFoundError(name)
    return handleFor(row) as unknown as Awaited<ReturnType<typeof original.get>>
  }
  Sandbox.listWith = async () =>
    ({
      sandboxes: [...world.values()]
        .filter((row) => !row.removed)
        .map(
          (row) =>
            handleFor(row) as unknown as Awaited<ReturnType<typeof original.get>>
        ),
      nextCursor: undefined,
    }) as Awaited<ReturnType<typeof original.listWith>>
  Sandbox.startDetached = async (name: string) => {
    const row = world.get(name)
    if (!row || row.removed) throw new SandboxNotFoundError(name)
    row.status = "running"
    return handleFor(row) as unknown as Awaited<
      ReturnType<typeof original.startDetached>
    >
  }
  Sandbox.builder = (() => {
    throw new Error("idle pause must not create a sandbox")
  }) as unknown as typeof Sandbox.builder
  Sandbox.remove = (async (name: string) => {
    const row = world.get(name)
    if (row) row.removed = true
  }) as unknown as typeof Sandbox.remove
}

async function pauseThroughHost(desktopId: string, sandboxId: string) {
  const marked: string[] = []
  const outcome = await pauseIdleDesktop({
    desktopId,
    sandboxId,
    publish: async (command) => {
      const reply = await answerMicrosandbox(command)
      if (reply.phase !== "paused") {
        throw new Error(`idle pause reply was ${reply.phase}`)
      }
    },
  })
  if (outcome === "paused") marked.push(desktopId)
  return marked
}

test("idle pause stops a legacy sandbox and resume keeps the marker and port", async () => {
  const legacy = "desk-6lyzutytm5gtufc00pj0r7ho8dsriqjz"
  const desktopId = "desktop-legacy"
  const world = new Map<string, Row>([
    [
      legacy,
      {
        name: legacy,
        port: 20_779,
        bind: "0.0.0.0",
        status: "running",
        marker: "survived",
        removed: false,
      },
    ],
  ])
  install(world)
  const marked = await pauseThroughHost(desktopId, legacy)
  assert.deepEqual(marked, [desktopId])
  assert.equal(world.get(legacy)?.status, "stopped")
  assert.equal(world.get(legacy)?.removed, false)
  assert.equal(world.get(legacy)?.marker, "survived")

  const resumed = await answerMicrosandbox({
    commandId: "cmd-resume",
    desktopId,
    sandboxId: legacy,
    action: "ensure-running",
  })
  assert.equal(resumed.sandboxId, legacy)
  assert.equal(resumed.phase, "running")
  if (resumed.phase !== "running") return
  assert.equal(resumed.vncPort, 20_779)
  const shell = await answerMicrosandbox({
    commandId: "cmd-marker",
    desktopId,
    sandboxId: legacy,
    action: "shell",
    command: "cat /home/marker",
  })
  assert.match(shell.stdout ?? "", /survived/)
  assert.equal(world.get(legacy)?.removed, false)
})

test("a failed pause does not mark the row and leaves the VM running", async () => {
  const name = "desk-user-1"
  const world = new Map<string, Row>([
    [
      name,
      {
        name,
        port: 20_111,
        bind: "0.0.0.0",
        status: "running",
        marker: "kept",
        removed: false,
      },
    ],
  ])
  install(world)
  const marked: string[] = []
  const outcome = await pauseIdleDesktop({
    desktopId: "desktop-1",
    sandboxId: name,
    publish: async () => {
      throw new Error("host did not reply")
    },
  })
  if (outcome === "paused") marked.push("desktop-1")
  assert.equal(outcome, "failed")
  assert.deepEqual(marked, [])
  assert.equal(world.get(name)?.status, "running")
})

test.after(() => {
  Sandbox.get = original.get
  Sandbox.listWith = original.listWith
  Sandbox.builder = original.builder
  Sandbox.startDetached = original.startDetached
  Sandbox.remove = original.remove
})
