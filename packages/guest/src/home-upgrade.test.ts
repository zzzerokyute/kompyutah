import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import {
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  truncate,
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

const tools = spawnSync(
  "bash",
  ["-c", "command -v tar && command -v gzip && command -v python3"],
  { encoding: "utf8" }
)
const realTar = tools.stdout?.split("\n")[0]?.trim()
const skip =
  tools.status === 0 ? false : "bash, tar, gzip, or python3 is not available"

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
  loseRegistration: () => void
  addVolume: (files: Record<string, string>) => Promise<void>
  events: () => Promise<string[]>
  hostArchives: () => Promise<string[]>
  tar: (script: string | null) => Promise<void>
}

type Registration = { mountsHome: boolean; status: string }

async function writeTree(
  root: string,
  files: Record<string, string>
): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true })
    await writeFile(join(root, path), content)
  }
}

async function withDirectorySandboxes(
  files: Record<string, string>,
  run: (world: World) => Promise<void>,
  options: { shippedInImage?: string[]; cdp?: boolean } = {}
): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "msb-upgrade-"))
  const previousHome = process.env.MSB_HOME
  const msbHome = join(root, "msb-home")
  process.env.MSB_HOME = msbHome
  const shims = join(root, "shims")
  const volume = join(root, "volume")
  const v1 = join(root, "v1")
  const eventLog = join(root, "events")
  const disk = join(msbHome, "sandboxes", SANDBOX, "upper.ext4")
  let boots = 0
  let live: Registration | null = { mountsHome: false, status: "running" }

  const shim = (name: string, body: string) =>
    writeFile(join(shims, name), `#!/bin/bash\n${body}\n`, { mode: 0o755 })
  await mkdir(shims, { recursive: true })
  await shim(
    "sudo",
    `[ "$*" = "-n /usr/local/sbin/desktop-maintenance migration" ] || exit 1
cat "${root}/import.tar.gz"`
  )
  await shim("chown", "exit 0")
  await shim("mise", "exit 0")
  await shim("timeout", 'shift\nexec "$@"')
  await shim(
    "node",
    options.cdp ? `echo close-chrome >> ${eventLog}` : "exit 1"
  )
  await shim("pkill", `echo stop-chrome >> ${eventLog}`)
  await shim("pgrep", "exit 1")
  await shim("kompyutah-ensure-browser", `echo start-chrome >> ${eventLog}`)
  await shim("tar", `echo "tar $1" >> ${eventLog}\nexec ${realTar} "$@"`)
  // Files on the image layer have no birth time, which a plain directory cannot reproduce.
  const shipped = join(root, "shipped")
  await writeFile(
    shipped,
    (options.shippedInImage ?? []).map((path) => join(v1, path)).join("\n")
  )
  await shim(
    "stat",
    `shift 3\nfor name; do grep -qxF "$PWD/$name" ${shipped} && born=0 || born=9; printf '%s %s\\0' $born "$name"; done`
  )
  for (const dir of ["tmp", "root", "home/agent"]) {
    await mkdir(join(v1, dir), { recursive: true })
  }
  await writeTree(v1, files)
  await mkdir(dirname(disk), { recursive: true })
  await writeFile(disk, v1)

  const inGuest = (text: string) => {
    const dir = readFileSync(disk, "utf8")
    return text.replace(
      /\/(root|home\/agent|tmp)(?=[/\s"};]|$)/gm,
      (_match, path: string) =>
        path === "home/agent" && live?.mountsHome ? volume : `${dir}/${path}`
    )
  }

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
    loseRegistration: () => {
      live = null
    },
    addVolume: (content) => writeTree(volume, content),
    events: async () =>
      existsSync(eventLog)
        ? (await readFile(eventLog, "utf8")).trim().split("\n")
        : [],
    hostArchives: async () => {
      const dir = join(msbHome, "upgrades")
      return existsSync(dir) ? readdir(dir) : []
    },
    tar: async (script) => {
      if (script === null) await rm(join(shims, "tar"), { force: true })
      else await shim("tar", script.replaceAll("REAL_TAR", realTar ?? "tar"))
    },
  }

  const handle = {
    name: SANDBOX,
    status: async () => live?.status ?? "stopped",
    config: async () => ({
      portsTcp: [{ hostPort: 20_010, guestPort: 6080, hostBind: "127.0.0.1" }],
      spec: {
        mounts: live?.mountsHome
          ? [{ type: "Named", name: "home", guest: "/home/agent" }]
          : [],
      },
    }),
    modify: async () => {},
    detach: async () => {},
    resume: async () => {
      if (live) live.status = "running"
    },
    requestStop: async () => {
      if (live) live.status = "stopped"
    },
    stopWithTimeout: async () => {
      if (world.stop === "fails") throw new Error("stop timed out")
      if (live) live.status = "stopped"
    },
    killWithTimeout: async () => {
      if (world.stop === "fails") throw new Error("kill timed out")
      if (live) live.status = "stopped"
    },
    fs: () => ({
      copyToHost: async (guestPath: string, hostPath: string) => {
        await copyFile(inGuest(guestPath), hostPath)
        if (world.read === "short") await truncate(hostPath, 40)
      },
      copyFromHost: (hostPath: string, guestPath: string) => {
        assert.equal(guestPath, "/run/kompyutah-import/home.tar.gz")
        return copyFile(hostPath, join(root, "import.tar.gz"))
      },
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
      const result = spawnSync("bash", ["-c", inGuest(script)], {
        encoding: "utf8",
        env: { HOME: root, PATH: `${shims}:${process.env.PATH}` },
      })
      return {
        stdout: () => result.stdout,
        stderr: () => result.stderr,
        code: result.status ?? 1,
      }
    },
  }

  Sandbox.get = (async (name: string) => {
    if (!live) throw new SandboxNotFoundError(name)
    return handle
  }) as unknown as typeof Sandbox.get
  Sandbox.listWith = (async () => ({
    sandboxes: [],
    nextCursor: undefined,
  })) as unknown as typeof Sandbox.listWith
  Sandbox.startDetached = (async () => {
    assert.ok(live)
    live.status = "running"
    return handle
  }) as unknown as typeof Sandbox.startDetached
  Sandbox.remove = (async () => {
    assert.ok(live)
    await rm(readFileSync(disk, "utf8"), { recursive: true, force: true })
    await rm(dirname(disk), { recursive: true, force: true })
    live = null
  }) as unknown as typeof Sandbox.remove
  Sandbox.builder = (() => {
    let mountsHome = false
    const builder: object = new Proxy(
      {},
      {
        get: (_target, key) => {
          if (key === "volume") mountsHome = true
          if (key !== "connectOrCreate") return () => builder
          return async () => {
            if (world.boot === "fails") throw new Error("no space for the VM")
            if (existsSync(dirname(disk))) {
              throw new Error(`sandbox not found: ${SANDBOX}`)
            }
            boots += 1
            const guest = join(root, `boot-${boots}`)
            for (const dir of ["tmp", "root", "home/agent"]) {
              await mkdir(join(guest, dir), { recursive: true })
            }
            await mkdir(dirname(disk), { recursive: true })
            await writeFile(disk, guest)
            live = { mountsHome, status: "running" }
            return handle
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
    await withDirectorySandboxes(HOME, async (world) => {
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
    await withDirectorySandboxes(HOME, async (world) => {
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
    await withDirectorySandboxes(HOME, async (world) => {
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
    await withDirectorySandboxes(HOME, async (world) => {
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
    await withDirectorySandboxes(HOME, async (world) => {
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
    await withDirectorySandboxes(HOME, async (world) => {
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
    await withDirectorySandboxes(
      { "root/.bashrc": "from the image" },
      async (world) => {
        await world.upgrade()
        assert.equal(world.oldExists(), false)
        assert.deepEqual(await world.hostArchives(), [])
        assert.equal(
          existsSync(join(process.env.MSB_HOME ?? "", "upgrades")),
          false
        )
      },
      { shippedInImage: ["root/.bashrc"] }
    )
  }
)

test("files from /root and /home/agent both arrive", { skip }, async () => {
  await withDirectorySandboxes(
    {
      ...HOME,
      "root/todo.txt": "outside the workspace",
      "home/agent/workspace/tool.txt": "written by a tool",
      "home/agent/.local/share/mise/installs/jq/1.8/bin/jq":
        "added by the user",
      "home/agent/.local/share/mise/installs/node/24/bin/node": "toolchain",
      "home/agent/.cache/mise/node.tar": "cache",
    },
    async (world) => {
      await world.upgrade()
      for (const [path, content] of [
        ["workspace/report.txt", "quarterly numbers"],
        ["todo.txt", "outside the workspace"],
        ["workspace/tool.txt", "written by a tool"],
        [".local/share/mise/installs/jq/1.8/bin/jq", "added by the user"],
      ] as const) {
        assert.equal(await readFile(world.newFile(path), "utf8"), content)
      }
      assert.equal(
        existsSync(world.newFile(".local/share/mise/installs/node")),
        false
      )
      assert.equal(existsSync(world.newFile(".cache")), false)
    },
    {
      shippedInImage: [
        "home/agent/.local/share/mise/installs/node",
        "home/agent/.local/share/mise/installs/node/24",
        "home/agent/.local/share/mise/installs/node/24/bin",
        "home/agent/.local/share/mise/installs/node/24/bin/node",
      ],
    }
  )
})

test(
  "a /root file that clashes with one from /home/agent is kept beside it",
  { skip },
  async () => {
    await withDirectorySandboxes(
      {
        "home/agent/notes/plan.txt": "agent plan",
        "root/notes/plan.txt": "root plan",
        "home/agent/notes/same.txt": "same",
        "root/notes/same.txt": "same",
        "home/agent/build": "a file",
        "root/build/out.txt": "in a directory",
      },
      async (world) => {
        await world.upgrade()
        for (const [path, content] of [
          ["notes/plan.txt", "agent plan"],
          ["from-root/notes/plan.txt", "root plan"],
          ["notes/same.txt", "same"],
          ["build", "a file"],
          ["from-root/build/out.txt", "in a directory"],
        ] as const) {
          assert.equal(await readFile(world.newFile(path), "utf8"), content)
        }
        assert.equal(
          existsSync(world.newFile("from-root/notes/same.txt")),
          false
        )
      }
    )
  }
)

test(
  "a v1 desktop upgraded onto an existing home volume keeps that volume's files",
  { skip },
  async () => {
    await withDirectorySandboxes(HOME, async (world) => {
      await world.addVolume({
        "workspace/report.txt": "written on v2",
        ".config/chromium/Default/Cookies": "v2 session",
      })
      await world.upgrade()
      assert.equal(
        await readFile(world.newFile("workspace/report.txt"), "utf8"),
        "quarterly numbers"
      )
      assert.equal(
        await readFile(world.newFile("workspace/report.txt.~1~"), "utf8"),
        "written on v2"
      )
      const profiles = (await readdir(world.newFile(".config"))).sort()
      assert.equal(profiles.length, 2)
      assert.equal(
        await readFile(
          world.newFile(`.config/${profiles[1]}/Default/Cookies`),
          "utf8"
        ),
        "v2 session"
      )
    })
  }
)

test(
  "Chrome is stopped while its profile is packed and extracted, then started",
  { skip },
  async () => {
    await withDirectorySandboxes(HOME, async (world) => {
      await world.upgrade()
      assert.deepEqual(await world.events(), [
        "stop-chrome",
        "tar -czf",
        "stop-chrome",
        "tar -xzf",
        "start-chrome",
      ])
    })
  }
)

test(
  "Chrome is closed over CDP, which saves its latest cookies, instead of being signalled",
  { skip },
  async () => {
    await withDirectorySandboxes(
      HOME,
      async (world) => {
        await world.upgrade()
        assert.deepEqual(await world.events(), [
          "close-chrome",
          "tar -czf",
          "close-chrome",
          "tar -xzf",
          "start-chrome",
        ])
      },
      { cdp: true }
    )
  }
)

test(
  "the old profile replaces the one the new desktop created at boot",
  { skip },
  async () => {
    await withDirectorySandboxes(HOME, async (world) => {
      world.boot = "fails"
      await assert.rejects(() => world.upgrade())
      await world.addVolume({
        ".config/chromium/Default/Cookies-wal": "fresh profile",
      })
      world.boot = "ok"
      await world.upgrade()
      assert.deepEqual(
        await readdir(world.newFile(".config/chromium/Default")),
        ["Cookies"]
      )
    })
  }
)

test(
  "a desktop that lost its registration is recovered and keeps its files",
  { skip },
  async () => {
    await withDirectorySandboxes(
      { ...HOME, "home/agent/workspace/tool.txt": "written by a tool" },
      async (world) => {
        world.loseRegistration()
        await world.upgrade()
        assert.equal(
          await readFile(world.newFile("workspace/report.txt"), "utf8"),
          "quarterly numbers"
        )
        assert.equal(
          await readFile(world.newFile("workspace/tool.txt"), "utf8"),
          "written by a tool"
        )
      }
    )
  }
)
