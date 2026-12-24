import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"

import type { MicrosandboxDesktopConfig } from "./microsandbox"

const VOLUME = "home-desk-desktop-1"
const SOURCE = "desk-desktop-1"

type Row = {
  status: string
  volume: string | null
  cpus: number | null
  memoryMib: number | null
}

const world = new Map<string, Row>()
let restoreFails = false
let checkpointMounts: string[] = []

// Restoring rejects a checkpoint whose mounts are not all supplied, and a disk volume attaches to one running sandbox.
class RestoreBuilder {
  private target = ""
  private mounted: string | null = null
  private cpuCount: number | null = null
  private memorySize: number | null = null

  name(name: string) {
    this.target = name
    return this
  }

  portBind() {
    return this
  }

  cpus(count: number) {
    this.cpuCount = count
    return this
  }

  memory(mib: number) {
    this.memorySize = mib
    return this
  }

  volume(
    guest: string,
    configure: (mount: { named: (name: string) => unknown }) => unknown
  ) {
    assert.equal(guest, "/home/agent")
    configure({
      named: (name) => {
        this.mounted = name
        return {}
      },
    })
    return this
  }

  async restore() {
    if (checkpointMounts.length > 0 && !this.mounted) {
      throw new Error("restore requires destination bindings for /home/agent")
    }
    const attached = [...world.values()].some(
      (row) => row.status === "running" && row.volume === this.mounted
    )
    if (this.mounted && attached) throw new Error("volume is already attached")
    if (restoreFails) throw new Error("no memory for the VM")
    world.set(this.target, {
      status: "stopped",
      volume: this.mounted,
      cpus: this.cpuCount,
      memoryMib: this.memorySize,
    })
    return { detach: async () => {} }
  }
}

Object.assign(createRequire(import.meta.url)("microsandbox/native"), {
  RestoreBuilder,
})
const { Checkpoint, Sandbox, SandboxNotFoundError } =
  await import("microsandbox")
const { createMicrosandboxRuntime } = await import("./microsandbox")

const original = {
  get: Sandbox.get,
  listWith: Sandbox.listWith,
  startDetached: Sandbox.startDetached,
  checkpointGet: Checkpoint.get,
}

function handleFor(name: string, row: Row) {
  return {
    name,
    status: async () => row.status,
    config: async () => ({
      portsTcp: [{ hostPort: 20_010, guestPort: 6080, hostBind: "127.0.0.1" }],
      spec: {
        mounts: row.volume
          ? [{ type: "Named", name: row.volume, guest: "/home/agent" }]
          : [],
      },
    }),
    modify: async () => {},
    stopWithTimeout: async () => {
      row.status = "stopped"
    },
    execWith: async () => ({
      stdout: () => "up\n",
      stderr: () => "",
      code: 0,
    }),
  }
}

test.before(() => {
  Sandbox.get = (async (name: string) => {
    const row = world.get(name)
    if (!row) throw new SandboxNotFoundError(name)
    return handleFor(name, row)
  }) as unknown as typeof Sandbox.get
  Sandbox.listWith = (async () => ({
    sandboxes: [...world].map(([name, row]) => handleFor(name, row)),
    nextCursor: undefined,
  })) as unknown as typeof Sandbox.listWith
  Sandbox.startDetached = (async (name: string) => {
    const row = world.get(name)
    assert.ok(row)
    row.status = "running"
    return handleFor(name, row)
  }) as unknown as typeof Sandbox.startDetached
  Checkpoint.get = (async () => ({
    manifest: async () => ({
      extensions: {
        "microsandbox.external-mounts": { guest_paths: checkpointMounts },
      },
    }),
  })) as unknown as typeof Checkpoint.get
})

test.after(() => {
  Sandbox.get = original.get
  Sandbox.listWith = original.listWith
  Sandbox.startDetached = original.startDetached
  Checkpoint.get = original.checkpointGet
})

async function restore(input: { mounts: string[]; fails: boolean }) {
  const home = await mkdtemp(join(tmpdir(), "msb-restore-"))
  const previousHome = process.env.MSB_HOME
  process.env.MSB_HOME = home
  checkpointMounts = input.mounts
  restoreFails = input.fails
  world.clear()
  world.set(SOURCE, {
    status: "running",
    volume: VOLUME,
    cpus: 2,
    memoryMib: 1536,
  })
  const config: MicrosandboxDesktopConfig = {
    image: "desktop:local",
    memoryMib: 1536,
    cpus: 2,
    vncHost: "127.0.0.1",
    vncBind: "127.0.0.1",
    listUsedVncPorts: async () => [],
    probeVncPort: async () => true,
    ensureHomeVolume: async () => VOLUME,
  }
  try {
    return await createMicrosandboxRuntime(config).restore({
      snapshotId: "snap-1",
      userId: "desktop-1",
    })
  } finally {
    if (previousHome === undefined) delete process.env.MSB_HOME
    else process.env.MSB_HOME = previousHome
    await rm(home, { recursive: true, force: true })
  }
}

test("a restored desktop has the home volume the running desktop had", async () => {
  const restored = await restore({ mounts: ["/home/agent"], fails: false })
  assert.deepEqual(world.get(restored.sandboxId), {
    status: "running",
    volume: VOLUME,
    cpus: 2,
    memoryMib: 1536,
  })
  assert.equal(world.get(SOURCE)?.status, "stopped")
})

test("a restored desktop keeps the plan CPU and memory", async () => {
  const restored = await restore({ mounts: ["/home/agent"], fails: false })
  assert.equal(world.get(restored.sandboxId)?.cpus, 2)
  assert.equal(world.get(restored.sandboxId)?.memoryMib, 1536)
})

test("a restore that fails leaves the previous desktop running", async () => {
  await assert.rejects(
    () => restore({ mounts: ["/home/agent"], fails: true }),
    { code: "MSB_RESTORE_FAILED", message: "no memory for the VM" }
  )
  assert.equal(world.get(SOURCE)?.status, "running")
})

test("a checkpoint from before the home volume keeps its own home", async () => {
  const restored = await restore({ mounts: [], fails: false })
  assert.equal(world.get(restored.sandboxId)?.volume, null)
  assert.equal(world.get(SOURCE)?.status, "running")
})
