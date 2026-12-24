import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"

import { parseServerEnv, type ServerEnv } from "./parse-server-env"
import {
  isTransientSecretsError,
  secretsErrorCode,
  secretsErrorStatus,
  secretsRetryBudgetMs,
  secretsRetryWaitMs,
} from "./secrets-retry"

const VAULT_SECRET_PATH = "/v1/secret/data/kompyutah"

const VAULT_ONLY_KEYS: readonly string[] = [
  "VAULT_MASTER_KEY",
  "VAULT_KEY_RING",
]

export type SecretScope = { vaultKeys?: boolean }

let boot: Promise<ServerEnv> | undefined

export function loadProcessSecrets(scope?: SecretScope): Promise<ServerEnv> {
  if (boot) return boot
  const pending = readProcessSecrets(scope).then(
    (value) => value,
    (error: unknown) => {
      if (boot === pending) boot = undefined
      throw error
    }
  )
  boot = pending
  return pending
}

async function readProcessSecrets(scope?: SecretScope): Promise<ServerEnv> {
  applyEnvFile(process.env, resolve(process.cwd(), ".env"), scope)
  const addr = process.env.VAULT_ADDR?.trim() ?? ""
  if (addr !== "") {
    const secret = await readVaultSecret(
      addr,
      process.env.VAULT_TOKEN?.trim() ?? ""
    )
    for (const [key, value] of Object.entries(secret)) {
      if (isWithheld(key, scope)) continue
      process.env[key] = value
    }
  }
  return parseServerEnv(process.env)
}

function isWithheld(key: string, scope?: SecretScope): boolean {
  return !scope?.vaultKeys && VAULT_ONLY_KEYS.includes(key)
}

export function applyEnvFile(
  env: NodeJS.ProcessEnv,
  filePath: string,
  scope?: SecretScope
): void {
  for (const key of VAULT_ONLY_KEYS) {
    if (isWithheld(key, scope)) delete env[key]
  }
  if (!existsSync(filePath)) return
  const text = readFileSync(filePath, "utf8")
  for (const rawLine of text.split("\n")) {
    const line = rawLine.replace(/\r$/, "").trim()
    if (line === "" || line.startsWith("#")) continue
    const body = line.startsWith("export ") ? line.slice(7).trim() : line
    const eq = body.indexOf("=")
    if (eq <= 0) continue
    const key = body.slice(0, eq).trim()
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue
    if (isWithheld(key, scope)) continue
    if (env[key] !== undefined && env[key] !== "") continue
    let value = body.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1)
    }
    env[key] = value
  }
}

class VaultStatusError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`Vault read failed (${status})`)
    this.name = "VaultStatusError"
    this.status = status
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

async function readVaultSecretOnce(
  addr: string,
  token: string
): Promise<Record<string, string>> {
  const base = addr.endsWith("/") ? addr.slice(0, -1) : addr
  const response = await fetch(`${base}${VAULT_SECRET_PATH}`, {
    headers: { "X-Vault-Token": token },
    signal: AbortSignal.timeout(3_000),
  })
  if (!response.ok) throw new VaultStatusError(response.status)
  return secretData(await response.json())
}

async function readVaultSecret(
  addr: string,
  token: string
): Promise<Record<string, string>> {
  if (token === "") throw new Error("VAULT_TOKEN is missing")
  const started = Date.now()
  const budget = secretsRetryBudgetMs()
  let failedAttempts = 0
  for (;;) {
    try {
      return await readVaultSecretOnce(addr, token)
    } catch (error) {
      if (!isTransientSecretsError(error)) throw error
      const remaining = budget - (Date.now() - started)
      if (remaining <= 0) throw error
      failedAttempts += 1
      const waitMs = Math.min(
        secretsRetryWaitMs(failedAttempts, Math.random()),
        remaining
      )
      console.error(
        JSON.stringify({
          event: "secrets_load_retry",
          attempt: failedAttempts,
          waitMs,
          code: secretsErrorCode(error) ?? null,
          status: secretsErrorStatus(error) ?? null,
        })
      )
      await sleep(waitMs)
    }
  }
}

function secretData(body: unknown): Record<string, string> {
  if (typeof body !== "object" || body === null) {
    throw new Error("Vault secret is empty")
  }
  const outer = (body as { data?: unknown }).data
  if (typeof outer !== "object" || outer === null) {
    throw new Error("Vault secret is empty")
  }
  const inner = (outer as { data?: unknown }).data
  if (typeof inner !== "object" || inner === null) {
    throw new Error("Vault secret is empty")
  }
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(inner)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue
    if (typeof value !== "string") {
      throw new Error(`Vault secret ${key} is not a string`)
    }
    out[key] = value
  }
  return out
}
