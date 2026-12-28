import assert from "node:assert/strict"
import test from "node:test"
import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import {
  jailArgs,
  jailedSnapshotSelector,
  requireJailStorage,
  verifyJail,
} from "./jail"

const plan = { cpus: 2, memoryMib: 1536, vncBind: "127.0.0.1" }
const binary = fileURLToPath(
  new URL("../node_modules/.bin/msb", import.meta.url)
)
for (const source of [
  { image: "alpine" },
  {
    snapshot: { group: "missing-grp", checkpoint: "missing-member" },
  },
]) {
  test(
    "jailed CLI rejects missing prerequisites for " + Object.keys(source)[0],
    () => {
      const home = mkdtempSync(join(tmpdir(), "msb-deny-"))
      try {
        const args = jailArgs(plan, "desk-test", 20001, "home-test", source)
        assert.ok(args.includes("linux-jail-v1"))
        assert.ok(args.includes("--require-running"))
        assert.throws(
          () =>
            execFileSync(binary, args, {
              env: { ...process.env, MSB_HOME: home },
              stdio: "pipe",
              timeout: 15000,
            }),
          "snapshot" in source
            ? /snapshot|checkpoint/i
            : /supervisor|supervised mode/i
        )
      } finally {
        rmSync(home, { recursive: true, force: true })
      }
    }
  )
}
test("reject absent jail, missing applied limits and oversized VM", () => {
  const isolation = {
    profile: "linux-jail-v1",
    applied: {
      max_tasks: { value: 256 },
      cpu_quota_millicores: { value: 2000 },
    },
  }
  assert.throws(() => verifyJail({}, plan, false))
  assert.throws(() =>
    verifyJail({ isolation: { profile: isolation.profile } }, plan, true)
  )
  const record = {
    isolation,
    active_config: { resources: { max_memory_mib: 1536 } },
  }
  verifyJail(record, plan, true)
  for (const key of ["max_tasks", "cpu_quota_millicores"] as const) {
    isolation.applied[key].value++
    assert.throws(() => verifyJail(record, plan, true))
    isolation.applied[key].value--
  }
  record.active_config.resources.max_memory_mib++
  assert.throws(() => verifyJail(record, plan, true))
})

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const address = server.address()
      server.close(() =>
        typeof address === "object" && address
          ? resolve(address.port)
          : reject(new Error("no port"))
      )
    })
  })
}

// Only a Linux supervisor can apply these, so the direct runtime drops them.
function withoutSupervisor(args: string[]): string[] {
  const valued = [
    "--isolation-profile",
    "--jail-max-tasks",
    "--jail-cpu-quota-millicores",
  ]
  return args.filter(
    (arg, i) =>
      arg !== "--supervised" &&
      arg !== "--require-running" &&
      !valued.includes(arg) &&
      !valued.includes(args[i - 1])
  )
}

const imageTar = process.env.MSB_TEST_IMAGE_TAR
test(
  "jailed create and snapshot restore mount the named home disk",
  {
    skip: imageTar ? false : "set MSB_TEST_IMAGE_TAR to an image archive",
    timeout: 300000,
  },
  async () => {
    // macOS tmpdir() overflows the runtime's Unix socket path limit.
    const home = mkdtempSync("/tmp/msb-home-")
    const msb = (...args: string[]) =>
      execFileSync(binary, args, {
        env: { ...process.env, MSB_HOME: home },
        encoding: "utf8",
        stdio: "pipe",
        timeout: 120000,
      }).trim()
    const small = { cpus: 1, memoryMib: 512, vncBind: "127.0.0.1" }
    const image = "jail-home-test:local"
    try {
      msb("image", "load", "-q", "-i", imageTar!, "-t", image)
      msb("volume", "create", "--kind", "disk", "--size", "8G", "home-test")
      msb(
        ...withoutSupervisor(
          jailArgs(small, "desk-a", await freePort(), "home-test", { image })
        )
      )
      assert.match(
        msb("exec", "desk-a", "--", "cat", "/proc/mounts"),
        /^\/dev\/vd\w+ \/home\/agent ext4 /m
      )
      msb(
        "exec",
        "desk-a",
        "--",
        "sh",
        "-c",
        "echo first > /var/tmp/checkpoint"
      )
      const reference = msb("snapshot", "create", "--sandbox", "desk-a", "grp")
        .split("\n")
        .at(-1)!
      const meta = JSON.parse(
        execFileSync(
          process.execPath,
          [
            "--input-type=module",
            "-e",
            `import { Checkpoint } from "microsandbox"
         const { group, id, reference } = await Checkpoint.get(process.argv[1])
         console.log(JSON.stringify({group, id, reference}))`,
            reference,
          ],
          {
            cwd: fileURLToPath(new URL("..", import.meta.url)),
            env: { ...process.env, MSB_HOME: home },
            encoding: "utf8",
          }
        )
      )
      assert.equal(meta.group, "grp")
      const snapshot = jailedSnapshotSelector(reference, meta)
      msb("exec", "desk-a", "--", "sh", "-c", "echo after > /home/agent/marker")
      msb(
        "exec",
        "desk-a",
        "--",
        "sh",
        "-c",
        "echo newer > /var/tmp/checkpoint"
      )
      msb("snapshot", "checkpoint", "grp")
      msb("stop", "desk-a")
      const restore = jailArgs(small, "desk-b", await freePort(), "home-test", {
        snapshot,
      })
      assert.throws(() => msb(...restore), /supervisor|supervised mode/i)
      msb(...withoutSupervisor(restore))
      assert.equal(
        msb("exec", "desk-b", "--", "cat", "/var/tmp/checkpoint"),
        "first"
      )
      assert.equal(
        msb("exec", "desk-b", "--", "cat", "/home/agent/marker"),
        "after"
      )
    } finally {
      for (const name of ["desk-b", "desk-a"]) {
        try {
          msb("stop", name)
        } catch {}
      }
      rmSync(home, { recursive: true, force: true })
    }
  }
)

test("a packaged CLI cannot silently diverge from the supervisor", () => {
  const original = process.env.MSB_PATH
  try {
    delete process.env.MSB_PATH
    assert.throws(requireJailStorage, /MSB_PATH/)
    process.env.MSB_PATH = "/tmp/other/msb"
    assert.throws(requireJailStorage, /MSB_PATH/)
  } finally {
    if (original === undefined) delete process.env.MSB_PATH
    else process.env.MSB_PATH = original
  }
})
