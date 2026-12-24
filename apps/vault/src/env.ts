import {
  type KeyProvider,
  createEnvKeyProvider,
  createVaultTransitKeyProvider,
} from "@kompyutah/vault"

export type VaultServiceConfig = {
  port: number
  token: string
  keyProvider: KeyProvider
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (!raw || !raw.trim()) return fallback
  const value = Number(raw)
  if (!Number.isInteger(value) || value <= 0 || value > 65535) {
    throw new Error(`VAULT_PORT must be a valid TCP port (got ${raw})`)
  }
  return value
}

export function loadVaultServiceConfig(
  source: NodeJS.ProcessEnv = process.env
): VaultServiceConfig {
  const isProd = source.NODE_ENV === "production"
  const port = parsePort(source.VAULT_PORT, 3012)

  let token = source.VAULT_SERVICE_TOKEN?.trim() ?? ""
  if (!token) {
    if (isProd) {
      throw new Error("VAULT_SERVICE_TOKEN is required in production")
    }
    token = "kompyutah-vault-dev-token-local-only-32chars"
  }
  if (isProd && token.length < 32) {
    throw new Error("VAULT_SERVICE_TOKEN must be at least 32 characters")
  }

  const transitKey = source.VAULT_TRANSIT_KEY?.trim() ?? ""
  let keyProvider: KeyProvider
  if (transitKey) {
    keyProvider = createVaultTransitKeyProvider({
      addr: source.VAULT_ADDR?.trim() ?? "",
      token: source.VAULT_TOKEN?.trim() ?? "",
      keyName: transitKey,
      mount: source.VAULT_TRANSIT_MOUNT?.trim() || "transit",
    })
  } else {
    const masterKey = source.VAULT_MASTER_KEY?.trim() ?? ""
    if (!masterKey) {
      throw new Error(
        "VAULT_MASTER_KEY is empty, so the vault service cannot start. Run `openssl rand -base64 32` and save the output as VAULT_MASTER_KEY for the vault process only (.env in local dev). Keep a copy: vault items cannot be decrypted without it. Set VAULT_TRANSIT_KEY instead to use HashiCorp Vault Transit."
      )
    }
    let keyRing: Record<string, string> | undefined
    const rawRing = source.VAULT_KEY_RING?.trim()
    if (rawRing) {
      keyRing = JSON.parse(rawRing) as Record<string, string>
    }
    keyProvider = createEnvKeyProvider(
      masterKey,
      source.VAULT_MASTER_KEY_ID?.trim() || "env:v1",
      keyRing
    )
  }

  return { port, token, keyProvider }
}
