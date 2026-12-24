import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../../..", import.meta.url))
const launcher = join(root, "scripts/dev-with-host-agent.sh")

const STUB = `#!/bin/sh
case "$*" in
  *apps/host-agent*) name=host-agent ;;
  *apps/vault*) name=vault ;;
  *apps/scheduler*) name=scheduler ;;
  *apps/realtime*) name=realtime ;;
  *) name=web ;;
esac
{ echo "args=$*"; env | grep -E '^VAULT_(MASTER_KEY|KEY_RING)=.'; } >"$SEEN/$name.tmp"
mv "$SEEN/$name.tmp" "$SEEN/$name"
[ "$name" = vault ] && [ -z "$VAULT_MASTER_KEY" ] && exit 1
exec sleep 30
`

async function until(ready: () => boolean): Promise<void> {
  const deadline = Date.now() + 10_000
  while (!ready()) {
    assert.ok(Date.now() < deadline, "the launcher did not get there in time")
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

async function launch(
  masterKey: string,
  check: (run: {
    seen: string
    stderr: () => string
    alive: () => boolean
  }) => Promise<void>
) {
  const dir = mkdtempSync(join(tmpdir(), "kompyutah-dev-"))
  const seen = join(dir, "seen")
  mkdirSync(seen)
  for (const name of ["node", "pnpm"]) {
    writeFileSync(join(dir, name), STUB)
    chmodSync(join(dir, name), 0o755)
  }
  writeFileSync(join(dir, ".env"), "VAULT_MASTER_KEY=\n")
  const child = spawn("sh", [launcher, "fake"], {
    cwd: dir,
    env: {
      NODE_ENV: "test",
      PATH: `${dir}:/usr/bin:/bin`,
      SEEN: seen,
      VAULT_MASTER_KEY: masterKey,
      VAULT_KEY_RING: masterKey && "throwaway-ring",
    },
    stdio: ["ignore", "ignore", "pipe"],
  })
  let stderr = ""
  child.stderr.setEncoding("utf8")
  child.stderr.on("data", (text) => {
    stderr += text
  })
  const closed = new Promise((resolve) => child.on("exit", resolve))
  try {
    await until(
      () => readdirSync(seen).filter((n) => !n.includes(".")).length === 5
    )
    await check({
      seen,
      stderr: () => stderr,
      alive: () => child.exitCode === null,
    })
  } finally {
    child.kill("SIGTERM")
    await closed
    rmSync(dir, { recursive: true, force: true })
  }
}

test("the dev launcher hands the vault keys to the vault process only", async () => {
  await launch("throwaway-master", async ({ seen }) => {
    for (const name of ["host-agent", "scheduler", "realtime", "web"]) {
      const text = readFileSync(join(seen, name), "utf8")
      assert.equal(text.includes("throwaway"), false, name)
      assert.equal(text.includes("--env-file"), false, name)
    }
    const vault = readFileSync(join(seen, "vault"), "utf8")
    assert.match(vault, /^VAULT_MASTER_KEY=throwaway-master$/m)
    assert.match(vault, /^VAULT_KEY_RING=throwaway-ring$/m)
  })
})

test("the dev stack keeps running without the vault when the key is empty", async () => {
  await launch("", async ({ stderr, alive }) => {
    await until(() => stderr().includes("Vault features are unavailable"))
    await new Promise((resolve) => setTimeout(resolve, 1_200))
    assert.equal(alive(), true)
    assert.equal(stderr().split("Vault features are unavailable").length, 2)
  })
})
