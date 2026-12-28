import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const guestRoot = fileURLToPath(new URL("..", import.meta.url))
const repoRoot = fileURLToPath(new URL("../../..", import.meta.url))
const productionEnv = join(repoRoot, "infra/isolation/host-agent.env.example")
const approvedGiB = 250
const bsize = 4096

function parseEnvFile(path: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    assert.ok(eq > 0, "invalid env line: " + trimmed)
    env[trimmed.slice(0, eq)] = trimmed.slice(eq + 1)
  }
  return env
}

function runJailStorageGuard(blocks: number): void {
  const home = "/var/lib/microsandbox-guard-test"
  const source = `
import { mock } from "node:test"
const home = ${JSON.stringify(home)}
const blocks = ${blocks}
const bsize = ${bsize}
mock.module("node:fs", {
  namedExports: {
    readFileSync: () =>
      JSON.stringify({
        supervisor: { jailer: { memory_overhead_mib: 768 } },
      }),
    statSync: (path) => ({
      dev: path === home ? 2 : 1,
    }),
    statfsSync: () => ({ type: 0xef53, blocks, bsize }),
  },
})
const { requireJailStorage } = await import("./src/jail.ts")
requireJailStorage()
`
  execFileSync(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      "--experimental-strip-types",
      "--import",
      join(repoRoot, "scripts/register-ts-hooks.mjs"),
      "--input-type=module",
      "-e",
      source,
    ],
    {
      cwd: guestRoot,
      env: {
        ...process.env,
        MSB_PATH: "/usr/local/bin/msb",
        MSB_HOME: home,
        MICROSANDBOX_STORAGE_GIB: String(approvedGiB),
      },
      stdio: "pipe",
    }
  )
}

test("production host-agent env carries the approved jail storage pool", () => {
  const env = parseEnvFile(productionEnv)
  assert.equal(env.MICROSANDBOX_VNC_BIND, "<VNC_GATEWAY>")
  assert.equal(env.MICROSANDBOX_VNC_HOST, "<RELAY_IP>")
  assert.equal(env.MSB_PATH, "/usr/local/bin/msb")
  assert.equal(env.MICROSANDBOX_STORAGE_GIB, String(approvedGiB))
  assert.equal(env.MICROSANDBOX_DESKTOP_CPUS, "2")
  assert.equal(env.MICROSANDBOX_DESKTOP_MEMORY_MIB, "1536")
})

test("requireJailStorage accepts an ext4 pool exactly at the approved limit", () => {
  const blocks = (approvedGiB * 2 ** 30) / bsize
  assert.doesNotThrow(() => runJailStorageGuard(blocks))
})

test("requireJailStorage rejects an ext4 pool larger than the approved limit", () => {
  const blocks = (approvedGiB * 2 ** 30) / bsize + 1
  assert.throws(() => runJailStorageGuard(blocks), {
    message: /MSB_HOME requires a dedicated capped ext4 filesystem/,
  })
})
