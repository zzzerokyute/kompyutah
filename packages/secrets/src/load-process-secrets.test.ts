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

if (process.env.BOOT_FIXTURE === "1") {
  const { loadProcessSecrets } = await import("./load-process-secrets")
  try {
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
  extra: Record<string, string | undefined>
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    BOOT_FIXTURE: "1",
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
  secret: Record<string, string>
): Promise<{ url: string; close: () => Promise<void> }> {
  const server: Server = createServer((req, res) => {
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
    server.listen(0, "127.0.0.1", () => {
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
