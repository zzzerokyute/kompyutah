import { z } from "zod"

export const VAULT_ITEM_KINDS = ["env_secret", "login", "wallet"] as const
export type VaultItemKind = (typeof VAULT_ITEM_KINDS)[number]

export const VAULT_ACCESS_POLICIES = ["auto", "approve"] as const
export type VaultAccessPolicy = (typeof VAULT_ACCESS_POLICIES)[number]

export const ENV_NAME_REGEX = /^[A-Z_][A-Z0-9_]*$/
export const PRIVATE_KEY_REGEX = /^0x[0-9a-fA-F]{64}$/
export const WEI_REGEX = /^[0-9]+$/
export const DEFAULT_WALLET_CHAIN_IDS = [4663] as const

export const envNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(ENV_NAME_REGEX, "Must use uppercase letters, numbers, and underscores")

export const privateKeySchema = z
  .string()
  .trim()
  .regex(PRIVATE_KEY_REGEX, "Must be a 0x-prefixed 32-byte hex private key")

export const weiStringSchema = z
  .string()
  .trim()
  .regex(WEI_REGEX, "Must be a non-negative integer string in wei")

export const chainIdListSchema = z
  .array(z.number().int().positive())
  .min(1, "Select at least one chain")
  .max(32)
  .transform((ids) => Array.from(new Set(ids)))

export const createEnvSecretInputSchema = z.object({
  kind: z.literal("env_secret"),
  envName: envNameSchema,
  label: z.string().trim().max(120).optional(),
  hints: z.string().trim().max(500).optional(),
  accessPolicy: z.enum(VAULT_ACCESS_POLICIES).default("auto"),
  value: z.string().min(1, "Secret value is required").max(16_384),
})

export const createLoginInputSchema = z.object({
  kind: z.literal("login"),
  websites: z.array(z.string().trim().min(1).max(255)).min(1).max(10),
  username: z.string().trim().max(255).optional(),
  label: z.string().trim().max(120).optional(),
  hints: z.string().trim().max(500).optional(),
  accessPolicy: z.enum(VAULT_ACCESS_POLICIES).default("auto"),
  password: z.string().min(1, "Password is required").max(4096),
})

export const createWalletInputSchema = z
  .object({
    kind: z.literal("wallet"),
    mode: z.enum(["generate", "import"]),
    privateKey: privateKeySchema.optional(),
    label: z.string().trim().min(1, "Label is required").max(120),
    hints: z.string().trim().max(500).optional(),
    accessPolicy: z.enum(VAULT_ACCESS_POLICIES).default("approve"),
    allowedChains: chainIdListSchema.default([...DEFAULT_WALLET_CHAIN_IDS]),
    maxTxValueWei: weiStringSchema.nullable().optional(),
    dailySpendLimitWei: weiStringSchema.nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.mode === "import" && !val.privateKey) {
      ctx.addIssue({
        code: "custom",
        path: ["privateKey"],
        message: "Private key is required when importing a wallet",
      })
    }
  })

export const createVaultItemInputSchema = z.discriminatedUnion("kind", [
  createEnvSecretInputSchema,
  createLoginInputSchema,
  createWalletInputSchema,
])

export type CreateEnvSecretInput = z.infer<typeof createEnvSecretInputSchema>
export type CreateLoginInput = z.infer<typeof createLoginInputSchema>
export type CreateWalletInput = z.infer<typeof createWalletInputSchema>
export type CreateVaultItemInput = z.infer<typeof createVaultItemInputSchema>

export const patchVaultItemInputSchema = z.object({
  label: z.string().trim().min(1).max(120).optional(),
  hints: z.string().trim().max(500).nullable().optional(),
  accessPolicy: z.enum(VAULT_ACCESS_POLICIES).optional(),
  envName: envNameSchema.optional(),
  value: z.string().min(1).max(16_384).optional(),
  websites: z
    .array(z.string().trim().min(1).max(255))
    .min(1)
    .max(10)
    .optional(),
  username: z.string().trim().max(255).nullable().optional(),
  password: z.string().min(1).max(4096).optional(),
  allowedChains: chainIdListSchema.optional(),
  maxTxValueWei: weiStringSchema.nullable().optional(),
  dailySpendLimitWei: weiStringSchema.nullable().optional(),
})

export type PatchVaultItemInput = z.infer<typeof patchVaultItemInputSchema>

export type EnvSecretMeta = Record<string, never>
export type LoginMeta = {
  websites: string[]
  username: string | null
}
export type WalletMeta = {
  address: `0x${string}`
  chainFamily: "evm"
  allowedChains: number[]
  maxTxValueWei: string | null
  dailySpendLimitWei: string | null
}

export type VaultSecretPayload =
  | { kind: "env_secret"; value: string }
  | { kind: "login"; password: string }
  | { kind: "wallet"; privateKey: `0x${string}` }

export type EncryptedSecretBlob = {
  secretCiphertext: string
  secretIv: string
  secretTag: string
  wrappedDek: string
  kekId: string
}

type PublicVaultItemBase = {
  id: string
  label: string
  hints: string | null
  accessPolicy: VaultAccessPolicy
  lastUsedAt: string | null
  createdAt: string
  updatedAt: string
}

export type PublicEnvSecretItem = PublicVaultItemBase & {
  kind: "env_secret"
  envName: string
}

export type PublicLoginItem = PublicVaultItemBase & {
  kind: "login"
  websites: string[]
  username: string | null
}

export type PublicWalletItem = PublicVaultItemBase & {
  kind: "wallet"
  address: `0x${string}`
  chainFamily: "evm"
  allowedChains: number[]
  maxTxValueWei: string | null
  dailySpendLimitWei: string | null
}

export type PublicVaultItem =
  | PublicEnvSecretItem
  | PublicLoginItem
  | PublicWalletItem

export type VaultItemCounts = {
  all: number
  login: number
  wallet: number
  env_secret: number
}

export type VaultListResponse = {
  items: PublicVaultItem[]
  counts: VaultItemCounts
}

export type WalletSendStatus =
  | "sent"
  | "signed"
  | "pending"
  | "unknown"
  | "failed"

/** What the vault recorded for one idempotency key. `replayed` means this request did not sign or broadcast. */
export type WalletSendOutcome = {
  approvalRequired: false
  status: WalletSendStatus
  replayed: boolean
  idempotencyKey: string
  from: `0x${string}`
  nonce: number | null
  txHash: string | null
  signedTransaction: `0x${string}` | null
  message: string
}

export type RedeemedEnvLease = {
  purpose: "env"
  userId: string
  desktopId: string
  itemIds: string[]
  envNames: string[]
  commandDigest?: string
  secrets: Record<string, string>
}

export type RedeemedLoginLease = {
  purpose: "login"
  userId: string
  desktopId: string
  itemIds: string[]
  websites: string[]
  username: string | null
  password: string
}

export type RedeemedLease = RedeemedEnvLease | RedeemedLoginLease
