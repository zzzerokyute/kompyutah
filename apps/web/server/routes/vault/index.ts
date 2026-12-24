import { Elysia } from "elysia"
import { eq } from "drizzle-orm"

import { desktop } from "@kompyutah/db/schema"
import { resolveUserEntitlements } from "@kompyutah/desktop/server"
import {
  type VaultItemKind,
  VaultClientError,
  createVaultItemInputSchema,
  patchVaultItemInputSchema,
} from "@kompyutah/vault"

import { db } from "@/server/db"
import { requireAuth } from "@/server/lib/require-auth"
import {
  VAULT_NOT_CONFIGURED_MESSAGE,
  getVaultClient,
} from "@/server/lib/vault-client"
import { recordAuditEvent } from "@/server/routes/desktop/service"

async function auditIfDesktop(
  userId: string,
  tool: string,
  summary: string
): Promise<void> {
  const [row] = await db
    .select({ id: desktop.id })
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)
  if (!row) return
  await recordAuditEvent({
    desktopId: row.id,
    userId,
    actor: "human",
    tool,
    summary,
  })
}

function vaultErrorResponse(error: unknown, set: { status?: number | string }) {
  if (error instanceof VaultClientError) {
    set.status = error.status
    return { code: error.code, message: error.message }
  }
  set.status = 502
  return {
    code: "VAULT_UNAVAILABLE",
    message: error instanceof Error ? error.message : "Vault service error",
  }
}

export const vaultRoutes = new Elysia({ prefix: "/vault" })
  .use(requireAuth)
  .get("/", { auth: true }, async ({ user, query, set }) => {
    const client = getVaultClient()
    if (!client) {
      set.status = 503
      return {
        code: "VAULT_NOT_CONFIGURED",
        message: VAULT_NOT_CONFIGURED_MESSAGE,
      }
    }
    try {
      const kindParam = typeof query.kind === "string" ? query.kind : undefined
      const kind: VaultItemKind | undefined =
        kindParam === "env_secret" ||
        kindParam === "login" ||
        kindParam === "wallet"
          ? kindParam
          : undefined
      const [list, entitlement] = await Promise.all([
        client.listItems(user.id, {
          kind,
          query: typeof query.query === "string" ? query.query : undefined,
          domain: typeof query.domain === "string" ? query.domain : undefined,
        }),
        resolveUserEntitlements(user.id),
      ])
      return {
        items: list.items,
        counts: list.counts,
        planName: entitlement.planName,
        maxVaultItems: entitlement.limits.maxVaultItems,
        remainingSlots: Math.max(
          0,
          entitlement.limits.maxVaultItems - list.counts.all
        ),
      }
    } catch (error) {
      return vaultErrorResponse(error, set)
    }
  })
  .post("/", { auth: true }, async ({ user, body, set }) => {
    const client = getVaultClient()
    if (!client) {
      set.status = 503
      return {
        code: "VAULT_NOT_CONFIGURED",
        message: VAULT_NOT_CONFIGURED_MESSAGE,
      }
    }
    const parsed = createVaultItemInputSchema.safeParse(body)
    if (!parsed.success) {
      set.status = 400
      return {
        code: "INVALID_INPUT",
        message: parsed.error.issues[0]?.message ?? "Invalid vault item",
      }
    }
    try {
      const entitlement = await resolveUserEntitlements(user.id)
      const item = await client.createItem(user.id, parsed.data, {
        maxItems: entitlement.limits.maxVaultItems,
      })
      const label =
        item.kind === "env_secret"
          ? item.envName
          : item.kind === "wallet"
            ? item.address
            : item.label
      await auditIfDesktop(
        user.id,
        "vault.item.create",
        `added ${item.kind} ${label}`
      )
      set.status = 201
      return { item }
    } catch (error) {
      return vaultErrorResponse(error, set)
    }
  })
  .patch("/:id", { auth: true }, async ({ user, params, body, set }) => {
    const client = getVaultClient()
    if (!client) {
      set.status = 503
      return {
        code: "VAULT_NOT_CONFIGURED",
        message: VAULT_NOT_CONFIGURED_MESSAGE,
      }
    }
    const parsed = patchVaultItemInputSchema.safeParse(body)
    if (!parsed.success) {
      set.status = 400
      return {
        code: "INVALID_INPUT",
        message: parsed.error.issues[0]?.message ?? "Invalid vault update",
      }
    }
    try {
      const item = await client.updateItem(user.id, params.id, parsed.data)
      await auditIfDesktop(
        user.id,
        "vault.item.update",
        `updated ${item.kind} ${item.label}`
      )
      return { item }
    } catch (error) {
      return vaultErrorResponse(error, set)
    }
  })
  .delete("/:id", { auth: true }, async ({ user, params, set }) => {
    const client = getVaultClient()
    if (!client) {
      set.status = 503
      return {
        code: "VAULT_NOT_CONFIGURED",
        message: VAULT_NOT_CONFIGURED_MESSAGE,
      }
    }
    try {
      const deleted = await client.deleteItem(user.id, params.id)
      await auditIfDesktop(
        user.id,
        "vault.item.delete",
        `deleted vault item ${params.id}`
      )
      return { deleted }
    } catch (error) {
      return vaultErrorResponse(error, set)
    }
  })
