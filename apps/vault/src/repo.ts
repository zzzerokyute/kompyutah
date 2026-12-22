import type {
  EncryptedSecretBlob,
  EnvSecretMeta,
  LoginMeta,
  PublicVaultItem,
  VaultAccessPolicy,
  VaultItemCounts,
  VaultItemKind,
  WalletMeta,
} from "@kompyutah/vault"

export type StoredVaultItem = {
  id: string
  userId: string
  kind: VaultItemKind
  label: string
  hints: string | null
  accessPolicy: VaultAccessPolicy
  envName: string | null
  metaJson: EnvSecretMeta | LoginMeta | WalletMeta
  blob: EncryptedSecretBlob
  lastUsedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export type NewVaultItemRecord = {
  id: string
  userId: string
  kind: VaultItemKind
  label: string
  hints: string | null
  accessPolicy: VaultAccessPolicy
  envName: string | null
  metaJson: EnvSecretMeta | LoginMeta | WalletMeta
  blob: EncryptedSecretBlob
}

export type UpdateVaultItemRecord = {
  label?: string
  hints?: string | null
  accessPolicy?: VaultAccessPolicy
  envName?: string | null
  metaJson?: EnvSecretMeta | LoginMeta | WalletMeta
  blob?: EncryptedSecretBlob
}

export type SpendVerdict =
  | { ok: true }
  | { ok: false; code: string; message: string }

export type VaultRepository = {
  listByUser(userId: string): Promise<StoredVaultItem[]>
  getById(userId: string, id: string): Promise<StoredVaultItem | null>
  getEnvSecretsByNames(
    userId: string,
    envNames: readonly string[]
  ): Promise<StoredVaultItem[]>
  createWithCap(
    record: NewVaultItemRecord,
    maxItems: number
  ): Promise<
    { ok: true; item: StoredVaultItem } | { ok: false; code: "CAP" | "DUP" }
  >
  update(
    userId: string,
    id: string,
    patch: UpdateVaultItemRecord
  ): Promise<
    | { ok: true; item: StoredVaultItem }
    | { ok: false; code: "NOT_FOUND" | "DUP" }
  >
  delete(userId: string, id: string): Promise<boolean>
  touchLastUsed(ids: readonly string[]): Promise<void>
  /** Sums spend, runs `authorize`, and inserts the entry as one atomic step per wallet. */
  reserveSpend(
    entry: {
      id: string
      itemId: string
      userId: string
      chainId: number
      toAddress: string
      valueWei: string
    },
    since: Date,
    authorize: (spentWei: bigint) => SpendVerdict
  ): Promise<SpendVerdict>
  setSpendTxHash(id: string, txHash: string): Promise<void>
  releaseSpend(id: string): Promise<void>
}

export function toPublicVaultItem(row: StoredVaultItem): PublicVaultItem {
  const base = {
    id: row.id,
    label: row.label,
    hints: row.hints,
    accessPolicy: row.accessPolicy,
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
  if (row.kind === "env_secret") {
    return {
      ...base,
      kind: "env_secret",
      envName: row.envName ?? "",
    }
  }
  if (row.kind === "login") {
    const meta = row.metaJson as LoginMeta
    return {
      ...base,
      kind: "login",
      websites: Array.isArray(meta.websites) ? meta.websites : [],
      username: meta.username ?? null,
    }
  }
  const meta = row.metaJson as WalletMeta
  return {
    ...base,
    kind: "wallet",
    address: meta.address,
    chainFamily: "evm",
    allowedChains: Array.isArray(meta.allowedChains) ? meta.allowedChains : [],
    maxTxValueWei: meta.maxTxValueWei ?? null,
    dailySpendLimitWei: meta.dailySpendLimitWei ?? null,
  }
}

export function countVaultItems(
  items: readonly PublicVaultItem[]
): VaultItemCounts {
  const counts: VaultItemCounts = {
    all: items.length,
    login: 0,
    wallet: 0,
    env_secret: 0,
  }
  for (const item of items) {
    counts[item.kind] += 1
  }
  return counts
}
