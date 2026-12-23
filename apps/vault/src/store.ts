import { and, desc, eq, gte, inArray, ne, sql } from "drizzle-orm"

import { db } from "@kompyutah/db"
import { user, vaultItem, vaultSpendLog } from "@kompyutah/db/schema"
import {
  type EnvSecretMeta,
  type LoginMeta,
  SPEND_PREDECESSOR,
  type SpendStatus,
  UNCOUNTED_SPEND_STATUS,
  type VaultAccessPolicy,
  type VaultItemKind,
  type WalletMeta,
} from "@kompyutah/vault"

import type { StoredVaultItem, VaultRepository } from "./repo"

export {
  type NewVaultItemRecord,
  type StoredVaultItem,
  type UpdateVaultItemRecord,
  type VaultRepository,
  countVaultItems,
  toPublicVaultItem,
} from "./repo"

function rowToStored(row: typeof vaultItem.$inferSelect): StoredVaultItem {
  return {
    id: row.id,
    userId: row.userId,
    kind: row.kind as VaultItemKind,
    label: row.label,
    hints: row.hints,
    accessPolicy: row.accessPolicy as VaultAccessPolicy,
    envName: row.envName,
    metaJson: row.metaJson as EnvSecretMeta | LoginMeta | WalletMeta,
    blob: {
      secretCiphertext: row.secretCiphertext,
      secretIv: row.secretIv,
      secretTag: row.secretTag,
      wrappedDek: row.wrappedDek,
      kekId: row.kekId,
    },
    lastUsedAt: row.lastUsedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const record = error as { code?: unknown; cause?: { code?: unknown } }
  return record.code === "23505" || record.cause?.code === "23505"
}

export function createDrizzleVaultRepository(): VaultRepository {
  return {
    async listByUser(userId) {
      const rows = await db
        .select()
        .from(vaultItem)
        .where(eq(vaultItem.userId, userId))
        .orderBy(desc(vaultItem.updatedAt))
      return rows.map(rowToStored)
    },
    async getById(userId, id) {
      const [row] = await db
        .select()
        .from(vaultItem)
        .where(and(eq(vaultItem.id, id), eq(vaultItem.userId, userId)))
        .limit(1)
      return row ? rowToStored(row) : null
    },
    async getEnvSecretsByNames(userId, envNames) {
      if (envNames.length === 0) return []
      const rows = await db
        .select()
        .from(vaultItem)
        .where(
          and(
            eq(vaultItem.userId, userId),
            eq(vaultItem.kind, "env_secret"),
            inArray(vaultItem.envName, [...envNames])
          )
        )
      return rows.map(rowToStored)
    },
    async createWithCap(record, maxItems) {
      try {
        return await db.transaction(async (tx) => {
          await tx
            .select({ id: user.id })
            .from(user)
            .where(eq(user.id, record.userId))
            .for("no key update")
          const [countRow] = await tx
            .select({ count: sql<number>`count(*)::int` })
            .from(vaultItem)
            .where(eq(vaultItem.userId, record.userId))
          if ((countRow?.count ?? 0) >= maxItems) {
            return { ok: false as const, code: "CAP" as const }
          }
          const [inserted] = await tx
            .insert(vaultItem)
            .values({
              id: record.id,
              userId: record.userId,
              kind: record.kind,
              label: record.label,
              hints: record.hints,
              accessPolicy: record.accessPolicy,
              envName: record.envName,
              metaJson: record.metaJson,
              secretCiphertext: record.blob.secretCiphertext,
              secretIv: record.blob.secretIv,
              secretTag: record.blob.secretTag,
              wrappedDek: record.blob.wrappedDek,
              kekId: record.blob.kekId,
            })
            .returning()
          return { ok: true as const, item: rowToStored(inserted) }
        })
      } catch (error) {
        if (isUniqueViolation(error)) {
          return { ok: false as const, code: "DUP" as const }
        }
        throw error
      }
    },
    async update(userId, id, patch) {
      try {
        const values: Partial<typeof vaultItem.$inferInsert> = {}
        if (patch.label !== undefined) values.label = patch.label
        if (patch.hints !== undefined) values.hints = patch.hints
        if (patch.accessPolicy !== undefined) {
          values.accessPolicy = patch.accessPolicy
        }
        if (patch.envName !== undefined) values.envName = patch.envName
        if (patch.metaJson !== undefined) values.metaJson = patch.metaJson
        if (patch.blob !== undefined) {
          values.secretCiphertext = patch.blob.secretCiphertext
          values.secretIv = patch.blob.secretIv
          values.secretTag = patch.blob.secretTag
          values.wrappedDek = patch.blob.wrappedDek
          values.kekId = patch.blob.kekId
        }
        const [updated] = await db
          .update(vaultItem)
          .set(values)
          .where(and(eq(vaultItem.id, id), eq(vaultItem.userId, userId)))
          .returning()
        if (!updated) return { ok: false, code: "NOT_FOUND" }
        return { ok: true, item: rowToStored(updated) }
      } catch (error) {
        if (isUniqueViolation(error)) {
          return { ok: false, code: "DUP" }
        }
        throw error
      }
    },
    async delete(userId, id) {
      const deleted = await db
        .delete(vaultItem)
        .where(and(eq(vaultItem.id, id), eq(vaultItem.userId, userId)))
        .returning({ id: vaultItem.id })
      return deleted.length > 0
    },
    async touchLastUsed(ids) {
      if (ids.length === 0) return
      await db
        .update(vaultItem)
        .set({ lastUsedAt: new Date() })
        .where(inArray(vaultItem.id, [...ids]))
    },
    async withSendLock(itemId, work) {
      return db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${itemId}, 0))`
        )
        return work()
      })
    },
    async reserveSpend(entry, since, authorize) {
      return db.transaction(async (tx) => {
        const [locked] = await tx
          .select({ id: vaultItem.id })
          .from(vaultItem)
          .where(
            and(
              eq(vaultItem.id, entry.itemId),
              eq(vaultItem.userId, entry.userId)
            )
          )
          .for("update")
        if (!locked) {
          return {
            kind: "refused",
            code: "NOT_FOUND",
            message: "Wallet item not found",
          }
        }
        const [existing] = await tx
          .select()
          .from(vaultSpendLog)
          .where(
            and(
              eq(vaultSpendLog.itemId, entry.itemId),
              eq(vaultSpendLog.idempotencyKey, entry.idempotencyKey)
            )
          )
        if (existing) {
          return {
            kind: "existing",
            entry: { ...existing, status: existing.status as SpendStatus },
          }
        }
        const rows = await tx
          .select({ valueWei: vaultSpendLog.valueWei })
          .from(vaultSpendLog)
          .where(
            and(
              eq(vaultSpendLog.itemId, entry.itemId),
              gte(vaultSpendLog.createdAt, since),
              ne(vaultSpendLog.status, UNCOUNTED_SPEND_STATUS)
            )
          )
        let spentWei = BigInt(0)
        for (const row of rows) {
          spentWei += BigInt(row.valueWei)
        }
        const verdict = authorize(spentWei)
        if (!verdict.ok) {
          return {
            kind: "refused",
            code: verdict.code,
            message: verdict.message,
          }
        }
        await tx
          .insert(vaultSpendLog)
          .values({ ...entry, status: "reserved", createdAt: new Date() })
        return { kind: "reserved" }
      })
    },
    async advanceSpend(id, next, txHash) {
      const advanced = await db
        .update(vaultSpendLog)
        .set({ status: next, ...(txHash ? { txHash } : {}) })
        .where(
          and(
            eq(vaultSpendLog.id, id),
            eq(vaultSpendLog.status, SPEND_PREDECESSOR[next])
          )
        )
        .returning({ id: vaultSpendLog.id })
      return advanced.length > 0
    },
  }
}
