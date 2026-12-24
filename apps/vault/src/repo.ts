import type {
  EncryptedSecretBlob,
  EnvSecretMeta,
  LoginMeta,
  PublicVaultItem,
  SettledSpendStatus,
  SpendStatus,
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

export type SpendRecord = {
  id: string
  status: SpendStatus
  requestHash: string | null
  txHash: string | null
  createdAt: Date
}

export type SpendReservation =
  | { kind: "reserved" }
  | { kind: "existing"; entry: SpendRecord }
  | { kind: "refused"; code: string; message: string }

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
  /**
   * Holds a lock for this wallet across vault processes until `work` finishes.
   * Used from the nonce read through broadcast so two replicas cannot share a nonce.
   */
  withSendLock<T>(itemId: string, work: () => Promise<T>): Promise<T>
  /**
   * One atomic step per wallet: returns the entry already stored under
   * `idempotencyKey`, or sums spend, runs `authorize`, and inserts a new one.
   */
  reserveSpend(
    entry: {
      id: string
      itemId: string
      userId: string
      chainId: number
      toAddress: string
      valueWei: string
      idempotencyKey: string
      requestHash: string
    },
    since: Date,
    authorize: (spentWei: bigint) => SpendVerdict
  ): Promise<SpendReservation>
  /** False when the entry is not in the state that may precede `next`. */
  advanceSpend(
    id: string,
    next: SettledSpendStatus,
    txHash?: string
  ): Promise<boolean>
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
