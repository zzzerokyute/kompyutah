import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { createServer, type Server } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

import { parseServerEnv } from "./parse-server-env"

const present = {
  NODE_ENV: "development",
  BETTER_AUTH_URL: "http://localhost:3000",
  BETTER_AUTH_SECRET: "test-secret-value",
  DATABASE_URL: "postgres://kompyutah:kompyutah@localhost:5432/kompyutah",
}

if (process.env.BOOT_FIXTURE === "1" || process.env.BOOT_FIXTURE === "twice") {
  const { loadProcessSecrets } = await import("./load-process-secrets")
  try {
    if (process.env.BOOT_FIXTURE === "twice") {
      let first = "loaded"
      try {
        await loadProcessSecrets()
      } catch {
        first = "failed"
      }
      const parsed = await loadProcessSecrets()
      process.stdout.write(
        JSON.stringify({
          first,
          database: parsed.DATABASE_URL,
        })
      )
      process.exit(0)
    }
    const parsed = await loadProcessSecrets()
    process.stdout.write(
      JSON.stringify({
        database: parsed.DATABASE_URL,
        authUrl: parsed.BETTER_AUTH_URL,
      })
    )
    process.exit(0)
  } catch (error) {
    const message = error instanceof Error ? error.message : "boot failed"
    process.stderr.write(message)
    process.exit(1)
  }
}

if (process.env.BOOT_FIXTURE === "instrumentation") {
  const { register } = await import("../../../apps/web/instrumentation")
  await register()
  process.stdout.write("still-running")
  process.exit(0)
}

if (
  process.env.BOOT_FIXTURE === "default-keys" ||
  process.env.BOOT_FIXTURE === "vault-keys"
) {
  const { loadProcessSecrets } = await import("./load-process-secrets")
  const parsed = await (process.env.BOOT_FIXTURE === "vault-keys"
    ? loadProcessSecrets({ vaultKeys: true })
    : loadProcessSecrets())
  process.stdout.write(
    JSON.stringify({
      masterKey: process.env.VAULT_MASTER_KEY ?? null,
      keyRing: process.env.VAULT_KEY_RING ?? null,
      serviceToken: process.env.VAULT_SERVICE_TOKEN ?? null,
      returned: "VAULT_MASTER_KEY" in parsed,
    })
  )
  process.exit(0)
}

const root = fileURLToPath(new URL("../../..", import.meta.url))

function boot(
  cwd: string,
  env: NodeJS.ProcessEnv
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "--experimental-strip-types",
        "--import",
        join(root, "scripts/register-ts-hooks.mjs"),
        fileURLToPath(import.meta.url),
      ],
      { cwd, env }
    )
    let stdout = ""
    let stderr = ""
    child.stdout.setEncoding("utf8")
    child.stderr.setEncoding("utf8")
    child.stdout.on("data", (chunk) => {
      stdout += chunk
    })
    child.stderr.on("data", (chunk) => {
      stderr += chunk
    })
    child.on("error", reject)
    child.on("close", (status) => {
      resolve({ status, stdout, stderr })
    })
  })
}

function childEnv(
  extra: Record<string, string | undefined>,
  fixture = "1"
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    BOOT_FIXTURE: fixture,
    NODE_ENV: extra.NODE_ENV === "production" ? "production" : "development",
  }
  for (const [key, value] of Object.entries(extra)) {
    if (key === "NODE_ENV" || value === undefined) continue
    env[key] = value
  }
  return env
}

function writeEnv(dir: string, values: Record<string, string>) {
  const lines = Object.entries(values).map(([key, value]) => `${key}=${value}`)
  writeFileSync(join(dir, ".env"), `${lines.join("\n")}\n`)
}

function listen(
  secret: Record<string, string>,
  options?: {
    port?: number
    onRequest?: (index: number) => number | undefined
  }
): Promise<{ url: string; close: () => Promise<void> }> {
  let requests = 0
  const server: Server = createServer((req, res) => {
    const index = requests
    requests += 1
    const override = options?.onRequest?.(index)
    if (override !== undefined) {
      res.writeHead(override)
      res.end()
      return
    }
    if (req.headers["x-vault-token"] !== "test-token") {
      res.writeHead(403)
      res.end()
      return
    }
    if (req.url !== "/v1/secret/data/kompyutah") {
      res.writeHead(404)
      res.end()
      return
    }
    res.writeHead(200, { "content-type": "application/json" })
    res.end(JSON.stringify({ data: { data: secret } }))
  })
  return new Promise((resolve, reject) => {
    server.listen(options?.port ?? 0, "127.0.0.1", () => {
      const address = server.address()
      if (address === null || typeof address === "string") {
        reject(new Error("vault test server has no port"))
        return
      }
      resolve({
        url: `http://127.0.0.1:${address.port}`,
        close: () =>
          new Promise((done, fail) => {
            server.close((error) => (error ? fail(error) : done()))
          }),
      })
    })
  })
}

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next") continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) {
      out.push(...sourceFiles(full))
      continue
    }
    if (name.endsWith(".ts") || name.endsWith(".tsx")) out.push(full)
  }
  return out
}

test("a missing required key fails boot from the env file", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kompyutah-env-"))
  writeEnv(dir, {
    NODE_ENV: present.NODE_ENV,
    BETTER_AUTH_URL: present.BETTER_AUTH_URL,
    BETTER_AUTH_SECRET: present.BETTER_AUTH_SECRET,
  })
  const result = await boot(dir, childEnv({}))
  assert.equal(result.status, 1)
  assert.match(result.stderr, /DATABASE_URL/)
})

test("a missing required key fails boot from Vault", async () => {
  const vault = await listen({
    NODE_ENV: present.NODE_ENV,
    BETTER_AUTH_URL: present.BETTER_AUTH_URL,
    BETTER_AUTH_SECRET: present.BETTER_AUTH_SECRET,
  })
  try {
    const dir = mkdtempSync(join(tmpdir(), "kompyutah-vault-"))
    const result = await boot(
      dir,
      childEnv({ VAULT_ADDR: vault.url, VAULT_TOKEN: "test-token" })
    )
    assert.equal(result.status, 1)
    assert.match(result.stderr, /DATABASE_URL/)
  } finally {
    await vault.close()
  }
})

test("a present key matches the env checker from the env file and from Vault", async () => {
  const accepted = parseServerEnv({ ...present })
  const dir = mkdtempSync(join(tmpdir(), "kompyutah-env-"))
  writeEnv(dir, present)
  const fromFile = await boot(dir, childEnv({}))
  assert.equal(fromFile.status, 0)
  assert.equal(JSON.parse(fromFile.stdout).database, accepted.DATABASE_URL)
  assert.equal(JSON.parse(fromFile.stdout).authUrl, accepted.BETTER_AUTH_URL)

  const vault = await listen(present)
  try {
    const vaultDir = mkdtempSync(join(tmpdir(), "kompyutah-vault-"))
    const fromVault = await boot(
      vaultDir,
      childEnv({ VAULT_ADDR: vault.url, VAULT_TOKEN: "test-token" })
    )
    assert.equal(fromVault.status, 0, fromVault.stderr)
    assert.equal(JSON.parse(fromVault.stdout).database, accepted.DATABASE_URL)
    assert.equal(JSON.parse(fromVault.stdout).authUrl, accepted.BETTER_AUTH_URL)
  } finally {
    await vault.close()
  }
})

test("Vault replaces the same key from the env file", async () => {
  const vaultUrl = "postgres://kompyutah:kompyutah@localhost:5432/from-vault"
  const accepted = parseServerEnv({ ...present, DATABASE_URL: vaultUrl })
  const vault = await listen({ ...present, DATABASE_URL: vaultUrl })
  try {
    const dir = mkdtempSync(join(tmpdir(), "kompyutah-vault-"))
    writeEnv(dir, present)
    const result = await boot(
      dir,
      childEnv({ VAULT_ADDR: vault.url, VAULT_TOKEN: "test-token" })
    )
    assert.equal(result.status, 0, result.stderr)
    assert.equal(JSON.parse(result.stdout).database, accepted.DATABASE_URL)
    assert.equal(JSON.parse(result.stdout).database, vaultUrl)
  } finally {
    await vault.close()
  }
})

function freePort(): Promise<number> {
  const server = createServer()
  return new Promise((resolve, reject) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address()
      if (address === null || typeof address === "string") {
        reject(new Error("no port"))
        return
      }
      const port = address.port
      server.close((error) => (error ? reject(error) : resolve(port)))
    })
  })
}

test("a vault client error is not retried", async () => {
  const vault = await listen(present, { onRequest: () => 401 })
  try {
    const dir = mkdtempSync(join(tmpdir(), "kompyutah-vault-"))
    const started = Date.now()
    const result = await boot(
      dir,
      childEnv({ VAULT_ADDR: vault.url, VAULT_TOKEN: "test-token" })
    )
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Vault read failed \(401\)/)
    assert.equal(result.stderr.includes("secrets_load_retry"), false)
    assert.equal(result.stderr.includes("test-token"), false)
    assert.ok(Date.now() - started < 3_000)
  } finally {
    await vault.close()
  }
})

test("a vault 503 is retried and then accepted", async () => {
  let failures = 0
  const vault = await listen(present, {
    onRequest: () => {
      if (failures < 2) {
        failures += 1
        return 503
      }
      return undefined
    },
  })
  try {
    const dir = mkdtempSync(join(tmpdir(), "kompyutah-vault-"))
    const result = await boot(
      dir,
      childEnv({ VAULT_ADDR: vault.url, VAULT_TOKEN: "test-token" })
    )
    assert.equal(result.status, 0, result.stderr)
    assert.equal(JSON.parse(result.stdout).database, present.DATABASE_URL)
    assert.match(result.stderr, /secrets_load_retry/)
    assert.equal(result.stderr.includes("test-token"), false)
    assert.equal(failures, 2)
  } finally {
    await vault.close()
  }
})

test("a failed vault read is not kept as the loaded secret", async () => {
  let failures = 0
  const vault = await listen(present, {
    onRequest: () => {
      if (failures < 1) {
        failures += 1
        return 500
      }
      return undefined
    },
  })
  try {
    const dir = mkdtempSync(join(tmpdir(), "kompyutah-vault-"))
    const result = await boot(
      dir,
      childEnv(
        {
          VAULT_ADDR: vault.url,
          VAULT_TOKEN: "test-token",
          SECRETS_RETRY_BUDGET_MS: "0",
        },
        "twice"
      )
    )
    assert.equal(result.status, 0, result.stderr)
    const body = JSON.parse(result.stdout) as {
      first: string
      database: string
    }
    assert.equal(body.first, "failed")
    assert.equal(body.database, present.DATABASE_URL)
  } finally {
    await vault.close()
  }
})

test("an unreachable vault that answers later is loaded without a restart", async () => {
  const port = await freePort()
  const dir = mkdtempSync(join(tmpdir(), "kompyutah-vault-"))
  const started = Date.now()
  const pending = boot(
    dir,
    childEnv({
      VAULT_ADDR: `http://127.0.0.1:${port}`,
      VAULT_TOKEN: "test-token",
    })
  )
  await new Promise((resolve) => setTimeout(resolve, 20_000))
  const vault = await listen(present, { port })
  try {
    const result = await pending
    const elapsed = Date.now() - started
    assert.equal(result.status, 0, result.stderr)
    assert.equal(JSON.parse(result.stdout).database, present.DATABASE_URL)
    assert.match(result.stderr, /secrets_load_retry/)
    assert.match(result.stderr, /ECONNREFUSED/)
    assert.equal(result.stderr.includes("test-token"), false)
    assert.ok(elapsed >= 20_000)
    assert.ok(elapsed < 90_000)
  } finally {
    await vault.close()
  }
})

test("an unreachable vault exits non-zero when the retry budget is spent", async () => {
  const port = await freePort()
  const dir = mkdtempSync(join(tmpdir(), "kompyutah-vault-"))
  const started = Date.now()
  const result = await boot(
    dir,
    childEnv({
      VAULT_ADDR: `http://127.0.0.1:${port}`,
      VAULT_TOKEN: "test-token",
      SECRETS_RETRY_BUDGET_MS: "1500",
    })
  )
  const elapsed = Date.now() - started
  assert.equal(result.status, 1)
  assert.match(result.stderr, /fetch failed/)
  assert.match(result.stderr, /secrets_load_retry/)
  assert.equal(result.stderr.includes("test-token"), false)
  assert.ok(elapsed >= 1_500)
  assert.ok(elapsed < 15_000)
})

test("a failed instrumentation hook exits instead of staying up", async () => {
  const vault = await listen(present, { onRequest: () => 403 })
  try {
    const dir = mkdtempSync(join(tmpdir(), "kompyutah-vault-"))
    const result = await boot(
      dir,
      childEnv(
        { VAULT_ADDR: vault.url, VAULT_TOKEN: "test-token" },
        "instrumentation"
      )
    )
    assert.equal(result.status, 1)
    assert.equal(result.stdout.includes("still-running"), false)
    assert.match(result.stderr, /secrets_load_failed/)
    assert.equal(result.stderr.includes("test-token"), false)
  } finally {
    await vault.close()
  }
})

test("only the vault process receives the vault keys from any source", async () => {
  const keys = {
    VAULT_MASTER_KEY: "throwaway-master-key",
    VAULT_KEY_RING: "throwaway-key-ring",
  }
  const token = { VAULT_SERVICE_TOKEN: "throwaway-service-token" }
  const fileDir = mkdtempSync(join(tmpdir(), "kompyutah-env-"))
  writeEnv(fileDir, { ...present, ...token, ...keys })
  const cleanDir = mkdtempSync(join(tmpdir(), "kompyutah-env-"))
  const vault = await listen({ ...present, ...token, ...keys })
  try {
    const sources: Array<[string, Record<string, string>]> = [
      [fileDir, {}],
      [cleanDir, { ...present, ...token, ...keys }],
      [cleanDir, { VAULT_ADDR: vault.url, VAULT_TOKEN: "test-token" }],
    ]
    for (const [dir, env] of sources) {
      const other = await boot(dir, childEnv(env, "default-keys"))
      assert.equal(other.status, 0, other.stderr)
      assert.deepEqual(JSON.parse(other.stdout), {
        masterKey: null,
        keyRing: null,
        serviceToken: token.VAULT_SERVICE_TOKEN,
        returned: false,
      })
      const own = await boot(dir, childEnv(env, "vault-keys"))
      assert.equal(own.status, 0, own.stderr)
      assert.deepEqual(JSON.parse(own.stdout), {
        masterKey: keys.VAULT_MASTER_KEY,
        keyRing: keys.VAULT_KEY_RING,
        serviceToken: token.VAULT_SERVICE_TOKEN,
        returned: false,
      })
    }
  } finally {
    await vault.close()
  }
})

test("only apps/vault asks the loader for the vault keys", () => {
  const asking = ["apps", "packages"]
    .flatMap((dir) => sourceFiles(join(root, dir)))
    .filter((file) => !file.endsWith(".test.ts"))
    .filter((file) => /vaultKeys:\s*true/.test(readFileSync(file, "utf8")))
  assert.deepEqual(asking, [join(root, "apps/vault/src/main.ts")])
})

test("domain and request routes do not import the loader", () => {
  const files = [
    ...sourceFiles(join(root, "packages/domain")),
    ...sourceFiles(join(root, "apps/web/server/routes")),
    ...sourceFiles(join(root, "apps/web/app")),
  ]
  for (const file of files) {
    const text = readFileSync(file, "utf8")
    assert.equal(text.includes("loadProcessSecrets"), false, file)
    assert.equal(text.includes("load-process-secrets"), false, file)
  }
})
