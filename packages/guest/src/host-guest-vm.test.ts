import "../test/direct-sdk.mjs"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"

import { parseHostGuestRequest } from "@kompyutah/contracts"
import type { HostGuestReply, HostGuestRequest } from "@kompyutah/domain"

import { guestErrorPayload } from "../../../apps/host-agent/src/answer"
import { createHostRpcMethods, DesktopRuntimeError } from "./index"

process.env.HOST_AGENT_RUNTIME = "microsandbox"
process.env.MICROSANDBOX_DESKTOP_IMAGE = "desktop:local"
process.env.MICROSANDBOX_VNC_BIND = "127.0.0.1"

type Row = {
  name: string
  port: number
  bind: string
  status: string
  files: Map<string, string>
  removed: boolean
}

const world = new Map<string, Row>()
const snapFiles = new Map<string, Map<string, string>>()

function installRestoreBuilder(): void {
  const require = createRequire(new URL("../package.json", import.meta.url))
  const native = require("microsandbox/native") as {
    RestoreBuilder: unknown
  }
  native.RestoreBuilder = class RestoreBuilder {
    private snapshotId: string
    private sandboxName = ""
    private port = 0
    private bind = "127.0.0.1"

    constructor(snapshotId: string) {
      this.snapshotId = snapshotId
    }

    name(name: string) {
      this.sandboxName = name
      return this
    }

    portBind(bind: string, port: number) {
      this.bind = bind
      this.port = port
      return this
    }

    cpus() {
      return this
    }

    memory() {
      return this
    }

    async restore() {
      const files = snapFiles.get(this.snapshotId)
      if (!files) throw new Error(`missing snapshot ${this.snapshotId}`)
      world.set(this.sandboxName, {
        name: this.sandboxName,
        port: this.port,
        bind: this.bind,
        status: "stopped",
        files: new Map(files),
        removed: false,
      })
      return { async detach() {} }
    }
  }
}

function handleFor(row: Row) {
  return {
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
      const next = options.ports?.[0]
      if (next) {
        row.port = next.hostPort
        row.bind = next.hostBind
      }
    },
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
    async execWith(_bin: string, configure: (builder: Builder) => Builder) {
      let args: string[] = []
      let input: Buffer | undefined
      const builder: Builder = {
        args(value: string[]) {
          args = value
          return builder
        },
        envs() {
          return builder
        },
        user() {
          return builder
        },
        timeoutMilliseconds() {
          return builder
        },
        stdinBytes(bytes: Buffer) {
          input = bytes
          return builder
        },
        stdinNull() {
          return builder
        },
      }
      configure(builder)
      if (_bin === "/usr/bin/python3") {
        const path = args[3]
        if (input) row.files.set(path, input.toString())
        return {
          stdout: () => row.files.get(path) ?? "",
          stderr: () => "",
          code: 0,
        }
      }
      const script = args.join("\n")
      if (script.includes("scrot")) {
        row.files.set("/tmp/kompyutah-shot.png", "PNG")
        return { stdout: () => "", stderr: () => "", code: 0 }
      }
      return { stdout: () => "up\n", stderr: () => "", code: 0 }
    },
    async execDetachedWith() {},
    fs() {
      return {
        async readToString(path: string) {
          const text = row.files.get(path)
          if (text === undefined) throw new Error(`no such file ${path}`)
          return text
        },
        async exists(path: string) {
          return row.files.has(path)
        },
        async write(path: string, content: string) {
          row.files.set(path, content)
        },
        async read(path: string) {
          const text = row.files.get(path)
          if (text === undefined) throw new Error(`no such file ${path}`)
          return Buffer.from(text)
        },
      }
    },
  }
}

type Builder = {
  args: (value: string[]) => Builder
  envs: () => Builder
  user: () => Builder
  timeoutMilliseconds: () => Builder
  stdinBytes: (bytes: Buffer) => Builder
  stdinNull: () => Builder
}

test("screenshot, files, restore, and delete use the mocked guest", async () => {
  installRestoreBuilder()
  const {
    Checkpoint,
    Sandbox,
    SandboxNotFoundError,
    Snapshot,
    SnapshotNotFoundError,
  } = await import("microsandbox")
  const { answerGuest } = await import("../../../apps/host-agent/src/answer")
  const snaps = new Set<string>(["snap-disk"])
  const groups = new Set<string>(["snap-disk"])
  snapFiles.set("snap-disk", new Map([["/home/agent/note", "from-snap"]]))
  const originalRemove = Checkpoint.remove
  const originalCheckpointGet = Checkpoint.get
  const originalGroupGet = Snapshot.get
  Checkpoint.get = (async (id: string) => {
    if (!snaps.has(id)) throw new SnapshotNotFoundError(id)
    return { group: id, manifest: async () => ({}) }
  }) as unknown as typeof Checkpoint.get
  Checkpoint.remove = (async (id: string) => {
    if (!snaps.has(id)) throw new SnapshotNotFoundError(id)
    snaps.delete(id)
  }) as typeof Checkpoint.remove
  Snapshot.get = (async (name: string) => {
    if (!groups.has(name)) throw new SnapshotNotFoundError(name)
    return {
      async remove() {
        groups.delete(name)
      },
    }
  }) as unknown as typeof Snapshot.get

  const original = {
    get: Sandbox.get,
    listWith: Sandbox.listWith,
    startDetached: Sandbox.startDetached,
    remove: Sandbox.remove,
    builder: Sandbox.builder,
  }
  world.set("desk-1", {
    name: "desk-1",
    port: 20_111,
    bind: "127.0.0.1",
    status: "running",
    files: new Map([["/home/agent/note", "kept"]]),
    removed: false,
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
    const row = world.get(name)
    if (!row || row.removed) throw new SandboxNotFoundError(name)
    row.status = "running"
    return handleFor(row)
  }) as unknown as typeof Sandbox.startDetached
  Sandbox.remove = (async (name: string) => {
    const row = world.get(name)
    if (row) row.removed = true
  }) as typeof Sandbox.remove
  Sandbox.builder = (() => {
    throw new Error("this test must not create a sandbox")
  }) as typeof Sandbox.builder

  const ask = async (request: HostGuestRequest): Promise<HostGuestReply> => {
    const parsed = parseHostGuestRequest(JSON.parse(JSON.stringify(request)))
    try {
      return await answerGuest(parsed)
    } catch (error) {
      const payload = guestErrorPayload(error)
      if (typeof payload === "string") {
        throw new DesktopRuntimeError(payload, 502, "DESKTOP_RUNTIME_ERROR")
      }
      throw new DesktopRuntimeError(
        payload.message,
        payload.status,
        payload.code
      )
    }
  }
  const guest = createHostRpcMethods({
    ask,
    desktopIdForUser: async () => "desktop-1",
    desktopIdForSandbox: async (sandboxId) => {
      assert.ok(sandboxId === "desk-1" || world.has(sandboxId))
      return "desktop-1"
    },
    vncHost: "127.0.0.1",
  })

  try {
    await guest.writeFile("desk-1", "/home/agent/extra", "more")
    assert.equal(await guest.readFile("desk-1", "/home/agent/extra"), "more")
    assert.equal(await guest.readFile("desk-1", "/home/agent/note"), "kept")
    const shot = Buffer.from(await guest.screenshot("desk-1"), "base64")
    assert.equal(shot.toString(), "PNG")
    assert.equal(world.get("desk-1")?.status, "running")

    const restored = await guest.restore({
      snapshotId: "snap-disk",
      userId: "user-1",
    })
    assert.notEqual(restored.sandboxId, "desk-1")
    assert.equal(typeof restored.vncPort, "number")
    assert.ok((restored.vncPort ?? 0) > 0)
    const restoredRow = world.get(restored.sandboxId)
    assert.equal(restoredRow?.status, "running")
    assert.equal(
      await guest.readFile(restored.sandboxId, "/home/agent/note"),
      "from-snap"
    )
    assert.equal(world.get("desk-1")?.files.get("/home/agent/note"), "kept")
    assert.equal(world.get("desk-1")?.removed, false)

    assert.equal(await guest.deleteSnapshot("missing-snap"), false)
    assert.equal(await guest.deleteSnapshot("snap-disk"), true)
    assert.equal(await guest.deleteSnapshot("snap-disk"), false)
    assert.equal(snaps.has("snap-disk"), false)
    assert.equal(groups.has("snap-disk"), false)
  } finally {
    Checkpoint.get = originalCheckpointGet
    Checkpoint.remove = originalRemove
    Snapshot.get = originalGroupGet
    Sandbox.get = original.get
    Sandbox.listWith = original.listWith
    Sandbox.startDetached = original.startDetached
    Sandbox.remove = original.remove
    Sandbox.builder = original.builder
  }
})
