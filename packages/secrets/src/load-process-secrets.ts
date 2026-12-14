import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"

import { parseServerEnv, type ServerEnv } from "./parse-server-env"

const VAULT_SECRET_PATH = "/v1/secret/data/kompyutah"

let boot: Promise<ServerEnv> | undefined

export function loadProcessSecrets(): Promise<ServerEnv> {
  boot ??= readProcessSecrets()
  return boot
}

async function readProcessSecrets(): Promise<ServerEnv> {
  applyEnvFile(process.env, resolve(process.cwd(), ".env"))
  const addr = process.env.VAULT_ADDR?.trim() ?? ""
  if (addr !== "") {
    const secret = await readVaultSecret(
      addr,
      process.env.VAULT_TOKEN?.trim() ?? ""
    )
    for (const [key, value] of Object.entries(secret)) {
      process.env[key] = value
    }
  }
  return parseServerEnv(process.env)
}

export function applyEnvFile(env: NodeJS.ProcessEnv, filePath: string): void {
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

async function readVaultSecret(
  addr: string,
  token: string
): Promise<Record<string, string>> {
  if (token === "") throw new Error("VAULT_TOKEN is missing")
  const base = addr.endsWith("/") ? addr.slice(0, -1) : addr
  const response = await fetch(`${base}${VAULT_SECRET_PATH}`, {
    headers: { "X-Vault-Token": token },
    signal: AbortSignal.timeout(3_000),
  })
  if (!response.ok) throw new Error(`Vault read failed (${response.status})`)
  return secretData(await response.json())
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
