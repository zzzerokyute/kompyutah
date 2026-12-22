import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import test from "node:test"

// The SDK's Volume.get cannot be reassigned, so replace the class before the runtime imports it.
let volumeExists = () => false
createRequire(import.meta.url)("microsandbox/native").Volume = {
  get: async () => {
    if (!volumeExists()) throw new Error("volume not found")
    return {}
  },
}
const { Sandbox, SandboxNotFoundError } = await import("microsandbox")
const { createMicrosandboxRuntime } = await import("./microsandbox")

const DESKTOP = "desktop-1"
const SANDBOX = "desk-desktop-1"

const realTar = spawnSync("bash", ["-c", "command -v tar && command -v gzip"], {
  encoding: "utf8",
})
  .stdout?.split("\n")[0]
  ?.trim()
const skip = realTar ? false : "bash, tar, or gzip is not available"

const original = {
  get: Sandbox.get,
  listWith: Sandbox.listWith,
  builder: Sandbox.builder,
  startDetached: Sandbox.startDetached,
  remove: Sandbox.remove,
}

test.after(() => {
  Sandbox.get = original.get
  Sandbox.listWith = original.listWith
  Sandbox.builder = original.builder
  Sandbox.startDetached = original.startDetached
  Sandbox.remove = original.remove
})

type World = {
  boot: "ok" | "fails"
  stop: "ok" | "fails"
  read: "ok" | "short"
  upgrade: () => Promise<unknown>
  oldFile: (path: string) => string
  newFile: (path: string) => string
  oldExists: () => boolean
  hostArchives: () => Promise<string[]>
  tar: (script: string | null) => Promise<void>
}

/**
 * Each sandbox is a directory. Guest commands run in real bash with the guest
 * paths rewritten into that directory, so the shipped scripts are what runs.
 */
async function withWorld(
  files: Record<string, string>,
  run: (world: World) => Promise<void>
): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "msb-upgrade-"))
  const previousHome = process.env.MSB_HOME
  process.env.MSB_HOME = join(root, "msb-home")
  const shims = join(root, "shims")
  const volume = join(root, "volume")
  const v1 = join(root, "v1")
  const v2 = join(root, "v2")
  const status = new Map<string, string>([[v1, "running"]])
  let live: string | null = v1

  const shim = (name: string, body: string) =>
    writeFile(join(shims, name), `#!/bin/bash\n${body}\n`, { mode: 0o755 })
  await mkdir(shims, { recursive: true })
  await shim("sudo", '[ "$1" = -n ] && shift\nexec "$@"')
  await shim("chown", "exit 0")
  await mkdir(join(v1, "tmp"), { recursive: true })
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(v1, path)), { recursive: true })
    await writeFile(join(v1, path), content)
  }

  const inGuest = (dir: string, text: string) =>
    text.replace(/\/(root|home\/agent|tmp)(?=[/\s"};]|$)/gm, `${dir}/$1`)

  const world: World = {
    boot: "ok",
    stop: "ok",
    read: "ok",
    upgrade: () =>
      createMicrosandboxRuntime({
        image: "desktop:local",
        memoryMib: 1536,
        cpus: 1,
        vncHost: "127.0.0.1",
        vncBind: "127.0.0.1",
        listUsedVncPorts: async () => [],
        probeVncPort: async () => true,
        ensureHomeVolume: async () => {
          await mkdir(volume, { recursive: true })
          return "home"
        },
      }).upgrade!(SANDBOX, DESKTOP),
    oldFile: (path) => join(v1, path),
    newFile: (path) => join(volume, path),
    oldExists: () => existsSync(v1),
    hostArchives: async () => {
      const host = process.env.MSB_HOME ?? ""
      if (!existsSync(host)) return []
      const entries = await readdir(host, {
        recursive: true,
        withFileTypes: true,
      })
      return entries.filter((entry) => entry.isFile()).map(({ name }) => name)
    },
    tar: async (script) => {
      if (script === null) await rm(join(shims, "tar"), { force: true })
      else await shim("tar", script.replaceAll("REAL_TAR", realTar ?? "tar"))
    },
  }

  const handleFor = (dir: string) => ({
    name: SANDBOX,
    status: async () => status.get(dir) ?? "stopped",
    config: async () => ({
      portsTcp: [{ hostPort: 20_010, guestPort: 6080, hostBind: "127.0.0.1" }],
    }),
    modify: async () => {},
    detach: async () => {},
    resume: async () => {
      status.set(dir, "running")
    },
    stopWithTimeout: async () => {
      if (world.stop === "fails") throw new Error("stop timed out")
      status.set(dir, "stopped")
    },
    killWithTimeout: async () => {
      if (world.stop === "fails") throw new Error("kill timed out")
      status.set(dir, "stopped")
    },
    fs: () => ({
      read: async (path: string) => {
        const bytes = await readFile(inGuest(dir, path))
        return world.read === "short" ? bytes.subarray(0, 40) : bytes
      },
      write: (path: string, bytes: Buffer) =>
        writeFile(inGuest(dir, path), bytes),
    }),
    execWith: async (
      _command: string,
      configure: (builder: unknown) => void
    ) => {
      let script = ""
      const builder = {
        args: (args: string[]) => {
          script = args[1] ?? ""
          return builder
        },
        envs: () => builder,
        timeoutMilliseconds: () => builder,
      }
      configure(builder)
      if (script.includes("127.0.0.1:6080")) {
        return { stdout: () => "up\n", stderr: () => "", code: 0 }
      }
      const result = spawnSync("bash", ["-c", inGuest(dir, script)], {
        encoding: "utf8",
        env: {
          HOME: join(dir, "home/agent"),
          PATH: `${shims}:${process.env.PATH}`,
        },
      })
      return {
        stdout: () => result.stdout,
        stderr: () => result.stderr,
        code: result.status ?? 1,
      }
    },
  })

  Sandbox.get = (async (name: string) => {
    if (!live) throw new SandboxNotFoundError(name)
    return handleFor(live)
  }) as unknown as typeof Sandbox.get
  Sandbox.listWith = (async () => ({
    sandboxes: [],
    nextCursor: undefined,
  })) as unknown as typeof Sandbox.listWith
  Sandbox.startDetached = (async () => {
    assert.ok(live)
    status.set(live, "running")
    return handleFor(live)
  }) as unknown as typeof Sandbox.startDetached
  Sandbox.remove = (async () => {
    assert.ok(live)
    await rm(live, { recursive: true, force: true })
    live = null
  }) as unknown as typeof Sandbox.remove
  Sandbox.builder = (() => {
    const builder: object = new Proxy(
      {},
      {
        get: (_target, key) => {
          if (key !== "connectOrCreate") return () => builder
          return async () => {
            if (world.boot === "fails") throw new Error("no space for the VM")
            await mkdir(join(v2, "home"), { recursive: true })
            await mkdir(join(v2, "tmp"), { recursive: true })
            await symlink(volume, join(v2, "home/agent"))
            live = v2
            status.set(v2, "running")
            return handleFor(v2)
          }
        },
      }
    )
    return builder
  }) as unknown as typeof Sandbox.builder
  volumeExists = () => existsSync(volume)

  try {
    await run(world)
  } finally {
    if (previousHome === undefined) delete process.env.MSB_HOME
    else process.env.MSB_HOME = previousHome
    await rm(root, { recursive: true, force: true })
  }
}

const HOME = {
  "root/workspace/report.txt": "quarterly numbers",
  "root/.config/chromium/Default/Cookies": "session",
}

test(
  "upgrade moves the home directories that exist and leaves nothing on the host",
  { skip },
  async () => {
    await withWorld(HOME, async (world) => {
      await world.upgrade()
      assert.equal(world.oldExists(), false)
      assert.equal(
        await readFile(world.newFile("workspace/report.txt"), "utf8"),
        "quarterly numbers"
      )
      assert.equal(
        await readFile(
          world.newFile(".config/chromium/Default/Cookies"),
          "utf8"
        ),
        "session"
      )
      assert.deepEqual(await world.hostArchives(), [])
    })
  }
)

test(
  "a boot failure after removal keeps the files on the host and a retry restores them",
  { skip },
  async () => {
    await withWorld(HOME, async (world) => {
      world.boot = "fails"
      await assert.rejects(() => world.upgrade(), { code: "MSB_CREATE_FAILED" })
      assert.equal(world.oldExists(), false)
      assert.equal((await world.hostArchives()).length, 1)

      world.boot = "ok"
      await world.upgrade()
      assert.equal(
        await readFile(world.newFile("workspace/report.txt"), "utf8"),
        "quarterly numbers"
      )
      assert.deepEqual(await world.hostArchives(), [])
    })
  }
)

test(
  "a failed extract fails the upgrade and a retry restores from the kept archive",
  { skip },
  async () => {
    await withWorld(HOME, async (world) => {
      await world.tar('[ "$1" = -xzf ] && exit 2\nexec REAL_TAR "$@"')
      await assert.rejects(() => world.upgrade(), {
        code: "MSB_UPGRADE_RESTORE_FAILED",
      })
      assert.equal((await world.hostArchives()).length, 1)

      await world.tar(null)
      await world.upgrade()
      assert.equal(
        await readFile(world.newFile("workspace/report.txt"), "utf8"),
        "quarterly numbers"
      )
      assert.deepEqual(await world.hostArchives(), [])
    })
  }
)

for (const [name, tar, read] of [
  ["tar fails", 'REAL_TAR "$@"\nexit 2', "ok"],
  [
    "the archive is truncated",
    'REAL_TAR "$@"\nhead -c 40 "$2" > "$2.cut"\nmv "$2.cut" "$2"',
    "ok",
  ],
  ["the copy to the host is short", 'exec REAL_TAR "$@"', "short"],
] as const) {
  test(`the old desktop is kept when ${name}`, { skip }, async () => {
    await withWorld(HOME, async (world) => {
      await world.tar(tar)
      world.read = read
      await assert.rejects(() => world.upgrade(), {
        code: "MSB_UPGRADE_BACKUP_FAILED",
      })
      assert.equal(
        await readFile(world.oldFile("root/workspace/report.txt"), "utf8"),
        "quarterly numbers"
      )
      assert.deepEqual(await world.hostArchives(), [])
    })
  })
}

test(
  "files changing while tar reads them do not fail the upgrade",
  { skip },
  async () => {
    await withWorld(HOME, async (world) => {
      await world.tar('REAL_TAR "$@"\n[ "$1" = -czf ] && exit 1\nexit 0')
      await world.upgrade()
      assert.equal(
        await readFile(world.newFile("workspace/report.txt"), "utf8"),
        "quarterly numbers"
      )
    })
  }
)

test(
  "a retry after a failed stop packs the files again",
  { skip },
  async () => {
    await withWorld(HOME, async (world) => {
      world.stop = "fails"
      await assert.rejects(() => world.upgrade())
      await writeFile(
        world.oldFile("root/workspace/report.txt"),
        "edited later"
      )

      world.stop = "ok"
      await world.upgrade()
      assert.equal(
        await readFile(world.newFile("workspace/report.txt"), "utf8"),
        "edited later"
      )
    })
  }
)

test(
  "a desktop with no home files upgrades without writing an archive",
  { skip },
  async () => {
    await withWorld({ "root/.bashrc": "alias ll=ls" }, async (world) => {
      await world.upgrade()
      assert.equal(world.oldExists(), false)
      assert.deepEqual(await world.hostArchives(), [])
      assert.equal(
        existsSync(join(process.env.MSB_HOME ?? "", "upgrades")),
        false
      )
    })
  }
)
