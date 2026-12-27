import assert from "node:assert/strict"
import test from "node:test"
import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { jailArgs, verifyJail } from "./jail"

const plan = { cpus: 2, memoryMib: 1536, vncBind: "127.0.0.1" }
for (const source of [{ image: "alpine" }, { snapshot: "checkpoint" }]) {
  test(
    "jailed CLI rejects missing prerequisites for " + Object.keys(source)[0],
    () => {
      const home = mkdtempSync(join(tmpdir(), "msb-deny-"))
      try {
        const args = jailArgs(plan, "desk-test", 20001, "home-test", source)
        assert.ok(args.includes("linux-jail-v1"))
        assert.ok(args.includes("--require-running"))
        const binary = fileURLToPath(
          new URL("../node_modules/.bin/msb", import.meta.url)
        )
        assert.throws(
          () =>
            execFileSync(binary, args, {
              env: { ...process.env, MSB_HOME: home },
              stdio: "pipe",
              timeout: 15000,
            }),
          source.snapshot
            ? /snapshot not found/i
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
