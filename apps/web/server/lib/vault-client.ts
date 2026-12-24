import "server-only"

import { type VaultClient, createVaultClient } from "@kompyutah/vault"

import { env } from "@/server/env"

let cached: VaultClient | null | undefined

export function getVaultClient(): VaultClient | null {
  if (cached !== undefined) return cached
  const url = env.VAULT_SERVICE_URL.trim()
  const token = env.VAULT_SERVICE_TOKEN.trim()
  if (!url || !token) {
    cached = null
    return null
  }
  cached = createVaultClient({ url, token })
  return cached
}

export const VAULT_NOT_CONFIGURED_MESSAGE =
  "Vault service is not configured. Set VAULT_SERVICE_URL and VAULT_SERVICE_TOKEN."
