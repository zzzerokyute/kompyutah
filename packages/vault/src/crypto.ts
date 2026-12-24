import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

import type {
  EncryptedSecretBlob,
  VaultItemKind,
  VaultSecretPayload,
} from "./types"

const DEK_BYTES = 32
const IV_BYTES = 12
const AUTH_TAG_BYTES = 16

export type KeyProvider = {
  readonly kekId: string
  wrapDek(dek: Buffer): Promise<string>
  unwrapDek(wrappedDek: string, kekId: string): Promise<Buffer>
}

function decodeMasterKey(base64Key: string, label: string): Buffer {
  const trimmed = base64Key.trim()
  if (!trimmed) {
    throw new Error(`${label} is empty`)
  }
  const key = Buffer.from(trimmed, "base64")
  if (key.length !== DEK_BYTES) {
    throw new Error(
      `${label} must decode to exactly ${DEK_BYTES} bytes (got ${key.length})`
    )
  }
  return key
}

export function createEnvKeyProvider(
  masterKeyBase64: string,
  kekId = "env:v1",
  keyRing?: Record<string, string>
): KeyProvider {
  const keys = new Map<string, Buffer>()
  keys.set(kekId, decodeMasterKey(masterKeyBase64, "VAULT_MASTER_KEY"))
  if (keyRing) {
    for (const [id, raw] of Object.entries(keyRing)) {
      if (id && raw) {
        keys.set(id, decodeMasterKey(raw, `VAULT_KEY_RING[${id}]`))
      }
    }
  }

  return {
    kekId,
    async wrapDek(dek: Buffer): Promise<string> {
      if (dek.length !== DEK_BYTES) {
        throw new Error(`DEK must be ${DEK_BYTES} bytes`)
      }
      const kek = keys.get(kekId)
      if (!kek) {
        throw new Error(`Unknown active KEK id: ${kekId}`)
      }
      const iv = randomBytes(IV_BYTES)
      const cipher = createCipheriv("aes-256-gcm", kek, iv, {
        authTagLength: AUTH_TAG_BYTES,
      })
      const ciphertext = Buffer.concat([cipher.update(dek), cipher.final()])
      const tag = cipher.getAuthTag()
      return `${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`
    },
    async unwrapDek(wrappedDek: string, targetKekId: string): Promise<Buffer> {
      const kek = keys.get(targetKekId)
      if (!kek) {
        throw new Error(`Unknown KEK id: ${targetKekId}`)
      }
      const parts = wrappedDek.split(":")
      if (parts.length !== 3) {
        throw new Error("Malformed wrapped DEK")
      }
      const [ivB64, tagB64, ctB64] = parts
      const iv = Buffer.from(ivB64, "base64")
      const tag = Buffer.from(tagB64, "base64")
      const ct = Buffer.from(ctB64, "base64")
      if (iv.length !== IV_BYTES || tag.length !== AUTH_TAG_BYTES) {
        throw new Error("Invalid wrapped DEK parameters")
      }
      const decipher = createDecipheriv("aes-256-gcm", kek, iv, {
        authTagLength: AUTH_TAG_BYTES,
      })
      decipher.setAuthTag(tag)
      const dek = Buffer.concat([decipher.update(ct), decipher.final()])
      if (dek.length !== DEK_BYTES) {
        throw new Error("Unwrapped DEK has invalid length")
      }
      return dek
    },
  }
}

export function createVaultTransitKeyProvider(options: {
  addr: string
  token: string
  keyName: string
  mount?: string
  timeoutMs?: number
  fetchImpl?: typeof fetch
}): KeyProvider {
  const base = options.addr.trim().replace(/\/+$/, "")
  const mount = (options.mount ?? "transit").replace(/^\/+|\/+$/g, "")
  const keyName = options.keyName.trim()
  const token = options.token.trim()
  const timeoutMs = options.timeoutMs ?? 5_000
  const fetchFn = options.fetchImpl ?? fetch
  if (!base) throw new Error("VAULT_ADDR is required for Transit key provider")
  if (!token)
    throw new Error("VAULT_TOKEN is required for Transit key provider")
  if (!keyName) throw new Error("VAULT_TRANSIT_KEY is required")

  const kekId = `transit:${mount}/${keyName}`

  async function postVault(
    path: string,
    body: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const res = await fetchFn(`${base}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Vault-Token": token,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) {
      throw new Error(`Vault Transit request failed (${res.status})`)
    }
    const json = (await res.json()) as { data?: Record<string, unknown> }
    if (!json.data || typeof json.data !== "object") {
      throw new Error("Vault Transit response missing data")
    }
    return json.data
  }

  return {
    kekId,
    async wrapDek(dek: Buffer): Promise<string> {
      const data = await postVault(`/v1/${mount}/encrypt/${keyName}`, {
        plaintext: dek.toString("base64"),
      })
      if (typeof data.ciphertext !== "string" || !data.ciphertext) {
        throw new Error("Vault Transit encrypt response missing ciphertext")
      }
      return data.ciphertext
    },
    async unwrapDek(wrappedDek: string, targetKekId: string): Promise<Buffer> {
      if (!targetKekId.startsWith("transit:")) {
        throw new Error(
          `Unsupported KEK id for Transit provider: ${targetKekId}`
        )
      }
      const data = await postVault(`/v1/${mount}/decrypt/${keyName}`, {
        ciphertext: wrappedDek,
      })
      if (typeof data.plaintext !== "string" || !data.plaintext) {
        throw new Error("Vault Transit decrypt response missing plaintext")
      }
      const dek = Buffer.from(data.plaintext, "base64")
      if (dek.length !== DEK_BYTES) {
        throw new Error("Unwrapped Transit DEK has invalid length")
      }
      return dek
    },
  }
}

function buildAad(userId: string, itemId: string, kind: VaultItemKind): Buffer {
  return Buffer.from(JSON.stringify([userId, itemId, kind]), "utf8")
}

export async function encryptVaultSecret(input: {
  userId: string
  itemId: string
  kind: VaultItemKind
  payload: VaultSecretPayload
  keyProvider: KeyProvider
}): Promise<EncryptedSecretBlob> {
  const dek = randomBytes(DEK_BYTES)
  const iv = randomBytes(IV_BYTES)
  const aad = buildAad(input.userId, input.itemId, input.kind)
  try {
    const cipher = createCipheriv("aes-256-gcm", dek, iv, {
      authTagLength: AUTH_TAG_BYTES,
    })
    cipher.setAAD(aad)
    const plaintext = Buffer.from(JSON.stringify(input.payload), "utf8")
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])
    const tag = cipher.getAuthTag()
    const wrappedDek = await input.keyProvider.wrapDek(dek)
    return {
      secretCiphertext: ciphertext.toString("base64"),
      secretIv: iv.toString("base64"),
      secretTag: tag.toString("base64"),
      wrappedDek,
      kekId: input.keyProvider.kekId,
    }
  } finally {
    dek.fill(0)
  }
}

export async function decryptVaultSecret<T extends VaultSecretPayload>(input: {
  userId: string
  itemId: string
  kind: T["kind"]
  blob: EncryptedSecretBlob
  keyProvider: KeyProvider
}): Promise<T> {
  const dek = await input.keyProvider.unwrapDek(
    input.blob.wrappedDek,
    input.blob.kekId
  )
  try {
    const iv = Buffer.from(input.blob.secretIv, "base64")
    const tag = Buffer.from(input.blob.secretTag, "base64")
    const ciphertext = Buffer.from(input.blob.secretCiphertext, "base64")
    const aad = buildAad(input.userId, input.itemId, input.kind)
    const decipher = createDecipheriv("aes-256-gcm", dek, iv, {
      authTagLength: AUTH_TAG_BYTES,
    })
    decipher.setAAD(aad)
    decipher.setAuthTag(tag)
    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ])
    const parsed = JSON.parse(plaintext.toString("utf8")) as T
    if (!parsed || typeof parsed !== "object" || parsed.kind !== input.kind) {
      throw new Error("Decrypted secret payload kind mismatch")
    }
    return parsed
  } finally {
    dek.fill(0)
  }
}

export function generateMasterKeyBase64(): string {
  return randomBytes(DEK_BYTES).toString("base64")
}
