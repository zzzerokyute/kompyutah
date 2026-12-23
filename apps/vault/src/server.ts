import { randomUUID, timingSafeEqual } from "node:crypto"
import {
  type IncomingMessage,
  type Server,
  type ServerResponse,
  createServer,
} from "node:http"
import { BaseError, isAddress, isHex } from "viem"
import { z } from "zod"

import {
  type KeyProvider,
  type LoginMeta,
  type PublicEnvSecretItem,
  type PublicLoginItem,
  STALE_RESERVATION_MS,
  type SettledSpendStatus,
  type SpendStatus,
  type VaultItemKind,
  type WalletMeta,
  type WalletSendOutcome,
  type WalletSendStatus,
  checkWalletPolicy,
  createVaultItemInputSchema,
  decryptVaultSecret,
  deriveEvmAddress,
  encryptVaultSecret,
  generateEvmWallet,
  matchesLoginWebsites,
  normalizeWebsiteList,
  patchVaultItemInputSchema,
  resolveChainRpcUrl,
  signOrSendWalletTransaction,
  signWalletMessage,
  signWalletTypedData,
  walletNeedsApproval,
  walletSendHash,
  weiStringSchema,
} from "@kompyutah/vault"

import { type LeaseStore, createLeaseStore } from "./leases"
import {
  type SpendVerdict,
  type VaultRepository,
  countVaultItems,
  toPublicVaultItem,
} from "./repo"

const DAY_MS = 24 * 60 * 60 * 1000

const createBodySchema = z.intersection(
  createVaultItemInputSchema,
  z.object({ maxItems: z.number().int().positive().max(10_000) })
)

const envLeaseSchema = z.object({
  userId: z.string().min(1),
  desktopId: z.string().min(1),
  envNames: z.array(z.string().min(1).max(128)).min(1).max(32),
  commandDigest: z
    .string()
    .regex(/^[0-9a-f]{64}$/, "commandDigest must be a SHA-256 hex digest")
    .optional(),
  approved: z.boolean().optional(),
})

const loginLeaseSchema = z.object({
  userId: z.string().min(1),
  desktopId: z.string().min(1),
  itemId: z.string().min(1),
  approved: z.boolean().optional(),
})

const redeemSchema = z.object({
  desktopId: z.string().min(1),
  commandDigest: z.string().optional(),
})

const signMessageSchema = z.object({
  userId: z.string().min(1),
  message: z.string().min(1),
  approved: z.boolean().optional(),
})

const signTypedDataSchema = z.object({
  userId: z.string().min(1),
  domain: z.record(z.string(), z.unknown()),
  types: z.record(z.string(), z.unknown()),
  primaryType: z.string().min(1),
  message: z.record(z.string(), z.unknown()),
  approved: z.boolean().optional(),
})

const sendTxSchema = z.object({
  userId: z.string().min(1),
  chainId: z.number().int().positive(),
  to: z.string().refine((to) => isAddress(to), "Invalid recipient address"),
  valueWei: weiStringSchema.optional(),
  data: z
    .string()
    .trim()
    .refine(
      (data) => data === "" || isHex(data),
      "Transaction data must be 0x-prefixed hex"
    )
    .optional(),
  broadcast: z.boolean().optional(),
  approved: z.boolean().optional(),
  idempotencyKey: z.string().trim().min(1).max(128),
})

const SEND_STATUS: Record<SpendStatus, WalletSendStatus> = {
  reserved: "pending",
  broadcasting: "unknown",
  sent: "sent",
  signed: "signed",
  failed: "failed",
}

const SEND_MESSAGES: Record<WalletSendStatus, string> = {
  sent: "The RPC accepted the transaction. Look up txHash on the chain to see whether it was mined.",
  signed:
    "Signed, not broadcast. The value still counts toward the 24h spend limit, because anyone who holds the signed transaction can broadcast it.",
  pending:
    "The first attempt with this idempotencyKey is still in progress. Call again with the same arguments to check it.",
  unknown:
    "The transaction was handed to the RPC but its acceptance is not confirmed, so it may be on the chain. Do not send it again with a new idempotencyKey until you have looked up txHash on the chain.",
  failed:
    "The attempt stopped before broadcast, so nothing was sent. To try again, use a new idempotencyKey.",
}

const REPLAY_MESSAGE =
  "This is the recorded result of an earlier identical request. Nothing was signed or sent now, and the vault does not keep signed transactions."

const SECOND_PAYMENT_MESSAGE =
  " To make a second identical payment on purpose, use a new idempotencyKey."

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(text),
  })
  res.end(text)
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > 256 * 1024) {
      throw new Error("Request body too large")
    }
    chunks.push(buf)
  }
  const text = Buffer.concat(chunks).toString("utf8").trim()
  if (!text) return {}
  return JSON.parse(text)
}

function authorized(req: IncomingMessage, expectedToken: string): boolean {
  const header = req.headers.authorization ?? ""
  if (!header.startsWith("Bearer ")) return false
  const provided = header.slice(7).trim()
  const a = Buffer.from(provided, "utf8")
  const b = Buffer.from(expectedToken, "utf8")
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function matchesSearch(
  item: ReturnType<typeof toPublicVaultItem>,
  query: string
): boolean {
  const q = query.toLowerCase()
  if (item.label.toLowerCase().includes(q)) return true
  if (item.hints?.toLowerCase().includes(q)) return true
  if (item.kind === "env_secret") return item.envName.toLowerCase().includes(q)
  if (item.kind === "login") {
    return (
      item.websites.some((w) => w.toLowerCase().includes(q)) ||
      (item.username?.toLowerCase().includes(q) ?? false)
    )
  }
  return item.address.toLowerCase().includes(q)
}

function checkTypedDataChain(
  meta: WalletMeta,
  domain: Record<string, unknown>,
  types: Record<string, unknown>
): SpendVerdict {
  // An explicit EIP712Domain type decides which domain fields are hashed, so a
  // chainId it does not list is not part of the signature.
  const domainType = types.EIP712Domain
  const chainIdIsSigned =
    domainType === undefined ||
    (Array.isArray(domainType) &&
      domainType.some((field) => field?.name === "chainId"))
  const { chainId } = domain
  if (
    !chainIdIsSigned ||
    !(typeof chainId === "number" || typeof chainId === "string") ||
    !/^(\d+|0x[0-9a-f]+)$/i.test(String(chainId))
  ) {
    return {
      ok: false,
      code: "WALLET_CHAIN_NOT_ALLOWED",
      message: `Typed data must be bound to a chain: set domain.chainId (allowed: ${meta.allowedChains.join(", ")})`,
    }
  }
  return checkWalletPolicy({
    allowedChains: meta.allowedChains,
    maxTxValueWei: null,
    dailySpendLimitWei: null,
    spentLast24hWei: BigInt(0),
    chainId: Number(chainId),
    valueWei: BigInt(0),
  })
}

export function createVaultServer(options: {
  repo: VaultRepository
  keyProvider: KeyProvider
  token: string
  leases?: LeaseStore
  onLog?: (entry: Record<string, unknown>) => void
}): Server {
  const leases = options.leases ?? createLeaseStore()
  const log = options.onLog ?? (() => {})

  // Bookkeeping only: the signature or broadcast already happened, so a failure
  // here must not be reported as a failed request.
  async function afterSigning(
    step: string,
    run: () => Promise<void>
  ): Promise<void> {
    try {
      await run()
    } catch (error) {
      log({
        event: "vault.wallet.bookkeeping_error",
        step,
        message: error instanceof Error ? error.message : "unknown",
      })
    }
  }

  return createServer(async (req, res) => {
    const method = req.method ?? "GET"
    const target = req.url ?? "/"
    if (!URL.canParse(target, "http://127.0.0.1")) {
      sendJson(res, 400, {
        code: "INVALID_INPUT",
        message: "Invalid request target",
      })
      return
    }
    const url = new URL(target, "http://127.0.0.1")
    const path = url.pathname

    if (method === "GET" && path === "/healthz") {
      res.writeHead(200, { "content-type": "text/plain" })
      res.end("ok")
      return
    }

    if (!authorized(req, options.token)) {
      sendJson(res, 401, { code: "UNAUTHORIZED", message: "Unauthorized" })
      return
    }

    try {
      const listMatch = path.match(/^\/v1\/users\/([^/]+)\/items$/)
      if (listMatch && method === "GET") {
        const userId = decodeURIComponent(listMatch[1])
        const raw = await options.repo.listByUser(userId)
        const allPublic = raw.map(toPublicVaultItem)
        const counts = countVaultItems(allPublic)
        const kind = url.searchParams.get("kind") as VaultItemKind | null
        const query = url.searchParams.get("query")?.trim() ?? ""
        const domain = url.searchParams.get("domain")?.trim() ?? ""

        let items = allPublic
        if (kind === "env_secret" || kind === "login" || kind === "wallet") {
          items = items.filter((item) => item.kind === kind)
        }
        if (domain) {
          const probeUrl = domain.includes("://") ? domain : `https://${domain}`
          items = items.filter(
            (item) =>
              item.kind === "login" &&
              matchesLoginWebsites(probeUrl, item.websites).ok
          )
        }
        if (query) {
          items = items.filter((item) => matchesSearch(item, query))
        }
        sendJson(res, 200, { items, counts })
        return
      }

      if (listMatch && method === "POST") {
        const userId = decodeURIComponent(listMatch[1])
        const parsed = createBodySchema.safeParse(await readJsonBody(req))
        if (!parsed.success) {
          sendJson(res, 400, {
            code: "INVALID_INPUT",
            message: parsed.error.issues[0]?.message ?? "Invalid vault item",
          })
          return
        }
        const data = parsed.data
        const itemId = randomUUID()
        let label = ""
        let envName: string | null = null
        let metaJson: Record<string, unknown> = {}
        let payload:
          | { kind: "env_secret"; value: string }
          | { kind: "login"; password: string }
          | { kind: "wallet"; privateKey: `0x${string}` }

        if (data.kind === "env_secret") {
          envName = data.envName
          label = data.label?.trim() || data.envName
          payload = { kind: "env_secret", value: data.value }
        } else if (data.kind === "login") {
          let websites: string[]
          try {
            websites = normalizeWebsiteList(data.websites)
          } catch (error) {
            sendJson(res, 400, {
              code: "INVALID_WEBSITE",
              message:
                error instanceof Error ? error.message : "Invalid website",
            })
            return
          }
          label = data.label?.trim() || websites[0]
          metaJson = { websites, username: data.username?.trim() || null }
          payload = { kind: "login", password: data.password }
        } else {
          const generated =
            data.mode === "generate"
              ? generateEvmWallet()
              : {
                  privateKey: data.privateKey! as `0x${string}`,
                  address: deriveEvmAddress(data.privateKey!),
                }
          label = data.label
          metaJson = {
            address: generated.address,
            chainFamily: "evm",
            allowedChains: data.allowedChains,
            maxTxValueWei: data.maxTxValueWei ?? null,
            dailySpendLimitWei: data.dailySpendLimitWei ?? null,
          }
          payload = { kind: "wallet", privateKey: generated.privateKey }
        }

        const blob = await encryptVaultSecret({
          userId,
          itemId,
          kind: data.kind,
          payload,
          keyProvider: options.keyProvider,
        })

        const created = await options.repo.createWithCap(
          {
            id: itemId,
            userId,
            kind: data.kind,
            label,
            hints: data.hints?.trim() || null,
            accessPolicy: data.accessPolicy,
            envName,
            metaJson: metaJson as WalletMeta | LoginMeta,
            blob,
          },
          data.maxItems
        )
        if (!created.ok) {
          if (created.code === "CAP") {
            sendJson(res, 403, {
              code: "VAULT_LIMIT_REACHED",
              message: `Vault item limit reached (${data.maxItems}). Upgrade your plan or delete an existing item.`,
            })
            return
          }
          sendJson(res, 409, {
            code: "VAULT_DUPLICATE_ENV",
            message: `An environment secret named ${envName} already exists`,
          })
          return
        }
        log({ event: "vault.item.create", userId, kind: data.kind, itemId })
        sendJson(res, 201, { item: toPublicVaultItem(created.item) })
        return
      }

      const itemMatch = path.match(/^\/v1\/users\/([^/]+)\/items\/([^/]+)$/)
      if (itemMatch && method === "PATCH") {
        const userId = decodeURIComponent(itemMatch[1])
        const id = decodeURIComponent(itemMatch[2])
        const existing = await options.repo.getById(userId, id)
        if (!existing) {
          sendJson(res, 404, { code: "NOT_FOUND", message: "Item not found" })
          return
        }
        const parsed = patchVaultItemInputSchema.safeParse(
          await readJsonBody(req)
        )
        if (!parsed.success) {
          sendJson(res, 400, {
            code: "INVALID_INPUT",
            message: parsed.error.issues[0]?.message ?? "Invalid patch",
          })
          return
        }
        const patch = parsed.data
        const updateRecord: Parameters<VaultRepository["update"]>[2] = {}
        if (patch.label !== undefined) updateRecord.label = patch.label
        if (patch.hints !== undefined) updateRecord.hints = patch.hints
        if (patch.accessPolicy !== undefined) {
          updateRecord.accessPolicy = patch.accessPolicy
        }

        if (existing.kind === "env_secret") {
          if (patch.envName !== undefined) updateRecord.envName = patch.envName
          if (patch.value !== undefined) {
            updateRecord.blob = await encryptVaultSecret({
              userId,
              itemId: id,
              kind: "env_secret",
              payload: { kind: "env_secret", value: patch.value },
              keyProvider: options.keyProvider,
            })
          }
        } else if (existing.kind === "login") {
          const prev = existing.metaJson as LoginMeta
          let nextWebsites = prev.websites
          if (patch.websites !== undefined) {
            try {
              nextWebsites = normalizeWebsiteList(patch.websites)
            } catch (error) {
              sendJson(res, 400, {
                code: "INVALID_WEBSITE",
                message:
                  error instanceof Error ? error.message : "Invalid website",
              })
              return
            }
          }
          if (patch.websites !== undefined || patch.username !== undefined) {
            updateRecord.metaJson = {
              websites: nextWebsites,
              username:
                patch.username !== undefined ? patch.username : prev.username,
            }
          }
          if (patch.password !== undefined) {
            updateRecord.blob = await encryptVaultSecret({
              userId,
              itemId: id,
              kind: "login",
              payload: { kind: "login", password: patch.password },
              keyProvider: options.keyProvider,
            })
          }
        } else {
          const prev = existing.metaJson as WalletMeta
          if (
            patch.allowedChains !== undefined ||
            patch.maxTxValueWei !== undefined ||
            patch.dailySpendLimitWei !== undefined
          ) {
            updateRecord.metaJson = {
              ...prev,
              allowedChains: patch.allowedChains ?? prev.allowedChains,
              maxTxValueWei:
                patch.maxTxValueWei !== undefined
                  ? patch.maxTxValueWei
                  : prev.maxTxValueWei,
              dailySpendLimitWei:
                patch.dailySpendLimitWei !== undefined
                  ? patch.dailySpendLimitWei
                  : prev.dailySpendLimitWei,
            }
          }
        }

        const updated = await options.repo.update(userId, id, updateRecord)
        if (!updated.ok) {
          sendJson(res, updated.code === "DUP" ? 409 : 404, {
            code: updated.code === "DUP" ? "VAULT_DUPLICATE_ENV" : "NOT_FOUND",
            message:
              updated.code === "DUP"
                ? "Duplicate environment variable name"
                : "Item not found",
          })
          return
        }
        log({ event: "vault.item.update", userId, itemId: id })
        sendJson(res, 200, { item: toPublicVaultItem(updated.item) })
        return
      }

      if (itemMatch && method === "DELETE") {
        const userId = decodeURIComponent(itemMatch[1])
        const id = decodeURIComponent(itemMatch[2])
        const deleted = await options.repo.delete(userId, id)
        if (!deleted) {
          sendJson(res, 404, { code: "NOT_FOUND", message: "Item not found" })
          return
        }
        log({ event: "vault.item.delete", userId, itemId: id })
        sendJson(res, 200, { deleted: true })
        return
      }

      if (method === "POST" && path === "/v1/leases/env") {
        const parsed = envLeaseSchema.safeParse(await readJsonBody(req))
        if (!parsed.success) {
          sendJson(res, 400, {
            code: "INVALID_INPUT",
            message: parsed.error.issues[0]?.message ?? "Invalid request",
          })
          return
        }
        const { userId, desktopId, envNames, commandDigest, approved } =
          parsed.data
        const uniqueNames = Array.from(new Set(envNames))
        const rows = await options.repo.getEnvSecretsByNames(
          userId,
          uniqueNames
        )
        const foundNames = new Set(rows.map((r) => r.envName ?? ""))
        const missing = uniqueNames.filter((name) => !foundNames.has(name))
        if (missing.length > 0) {
          sendJson(res, 404, {
            code: "VAULT_SECRET_NOT_FOUND",
            message: `Missing env secret(s) in Vault: ${missing.join(", ")}`,
          })
          return
        }
        const gated = rows.filter((r) => r.accessPolicy === "approve")
        if (gated.length > 0 && !approved) {
          sendJson(res, 200, {
            approvalRequired: true,
            items: gated.map((r) => ({
              id: r.id,
              envName: r.envName ?? "",
              label: r.label,
              accessPolicy: r.accessPolicy,
            })),
          })
          return
        }
        const secrets: Record<string, string> = {}
        for (const row of rows) {
          const decrypted = await decryptVaultSecret<{
            kind: "env_secret"
            value: string
          }>({
            userId,
            itemId: row.id,
            kind: "env_secret",
            blob: row.blob,
            keyProvider: options.keyProvider,
          })
          if (row.envName) secrets[row.envName] = decrypted.value
        }
        const itemIds = rows.map((r) => r.id)
        const lease = leases.issue({
          purpose: "env",
          userId,
          desktopId,
          itemIds,
          envNames: uniqueNames,
          commandDigest,
          secrets,
        })
        await options.repo.touchLastUsed(itemIds)
        log({ event: "vault.lease.env", userId, desktopId, keys: uniqueNames })
        sendJson(res, 200, {
          approvalRequired: false,
          leaseId: lease.leaseId,
          expiresAt: lease.expiresAt,
          items: rows.map((r) => toPublicVaultItem(r) as PublicEnvSecretItem),
        })
        return
      }

      if (method === "POST" && path === "/v1/leases/login") {
        const parsed = loginLeaseSchema.safeParse(await readJsonBody(req))
        if (!parsed.success) {
          sendJson(res, 400, {
            code: "INVALID_INPUT",
            message: parsed.error.issues[0]?.message ?? "Invalid request",
          })
          return
        }
        const { userId, desktopId, itemId, approved } = parsed.data
        const row = await options.repo.getById(userId, itemId)
        if (!row || row.kind !== "login") {
          sendJson(res, 404, {
            code: "NOT_FOUND",
            message: "Login item not found",
          })
          return
        }
        const publicItem = toPublicVaultItem(row) as PublicLoginItem
        if (row.accessPolicy === "approve" && !approved) {
          sendJson(res, 200, { approvalRequired: true, item: publicItem })
          return
        }
        const decrypted = await decryptVaultSecret<{
          kind: "login"
          password: string
        }>({
          userId,
          itemId: row.id,
          kind: "login",
          blob: row.blob,
          keyProvider: options.keyProvider,
        })
        const lease = leases.issue({
          purpose: "login",
          userId,
          desktopId,
          itemIds: [row.id],
          websites: publicItem.websites,
          username: publicItem.username,
          password: decrypted.password,
        })
        await options.repo.touchLastUsed([row.id])
        log({ event: "vault.lease.login", userId, desktopId, itemId })
        sendJson(res, 200, {
          approvalRequired: false,
          leaseId: lease.leaseId,
          expiresAt: lease.expiresAt,
          item: publicItem,
        })
        return
      }

      const redeemMatch = path.match(/^\/v1\/leases\/([^/]+)\/redeem$/)
      if (redeemMatch && method === "POST") {
        const leaseId = decodeURIComponent(redeemMatch[1])
        const parsed = redeemSchema.safeParse(await readJsonBody(req))
        if (!parsed.success) {
          sendJson(res, 400, {
            code: "INVALID_INPUT",
            message: "desktopId is required",
          })
          return
        }
        const payload = leases.redeem(leaseId, parsed.data.desktopId)
        if (
          payload?.purpose === "env" &&
          payload.commandDigest !== parsed.data.commandDigest
        ) {
          sendJson(res, 403, {
            code: "LEASE_COMMAND_MISMATCH",
            message: "Vault lease was issued for a different command",
          })
          return
        }
        if (!payload) {
          sendJson(res, 404, {
            code: "LEASE_INVALID",
            message: "Vault lease is invalid, expired, or already used",
          })
          return
        }
        sendJson(res, 200, payload)
        return
      }

      const walletMatch = path.match(
        /^\/v1\/wallets\/([^/]+)\/(sign-message|sign-typed-data|send-transaction)$/
      )
      if (walletMatch && method === "POST") {
        const itemId = decodeURIComponent(walletMatch[1])
        const action = walletMatch[2]
        const rawBody = await readJsonBody(req)

        if (action === "sign-message") {
          const parsed = signMessageSchema.safeParse(rawBody)
          if (!parsed.success) {
            sendJson(res, 400, {
              code: "INVALID_INPUT",
              message: parsed.error.issues[0]?.message ?? "Invalid request",
            })
            return
          }
          const row = await options.repo.getById(parsed.data.userId, itemId)
          if (!row || row.kind !== "wallet") {
            sendJson(res, 404, {
              code: "NOT_FOUND",
              message: "Wallet item not found",
            })
            return
          }
          const meta = row.metaJson as WalletMeta
          if (
            !parsed.data.approved &&
            walletNeedsApproval(row.accessPolicy, { kind: "message" })
          ) {
            sendJson(res, 200, {
              approvalRequired: true,
              address: meta.address,
              label: row.label,
            })
            return
          }
          const secret = await decryptVaultSecret<{
            kind: "wallet"
            privateKey: `0x${string}`
          }>({
            userId: parsed.data.userId,
            itemId: row.id,
            kind: "wallet",
            blob: row.blob,
            keyProvider: options.keyProvider,
          })
          const signed = await signWalletMessage({
            privateKey: secret.privateKey,
            message: parsed.data.message,
          })
          await afterSigning("touch", () =>
            options.repo.touchLastUsed([row.id])
          )
          log({
            event: "vault.wallet.sign_message",
            userId: parsed.data.userId,
            itemId,
            address: signed.address,
          })
          sendJson(res, 200, {
            approvalRequired: false,
            address: signed.address,
            signature: signed.signature,
          })
          return
        }

        if (action === "sign-typed-data") {
          const parsed = signTypedDataSchema.safeParse(rawBody)
          if (!parsed.success) {
            sendJson(res, 400, {
              code: "INVALID_INPUT",
              message: parsed.error.issues[0]?.message ?? "Invalid request",
            })
            return
          }
          const row = await options.repo.getById(parsed.data.userId, itemId)
          if (!row || row.kind !== "wallet") {
            sendJson(res, 404, {
              code: "NOT_FOUND",
              message: "Wallet item not found",
            })
            return
          }
          const meta = row.metaJson as WalletMeta
          const chainPolicy = checkTypedDataChain(
            meta,
            parsed.data.domain,
            parsed.data.types
          )
          if (!chainPolicy.ok) {
            sendJson(res, 403, {
              code: chainPolicy.code,
              message: chainPolicy.message,
            })
            return
          }
          if (
            !parsed.data.approved &&
            walletNeedsApproval(row.accessPolicy, { kind: "typed_data" })
          ) {
            sendJson(res, 200, {
              approvalRequired: true,
              address: meta.address,
              label: row.label,
            })
            return
          }
          const secret = await decryptVaultSecret<{
            kind: "wallet"
            privateKey: `0x${string}`
          }>({
            userId: parsed.data.userId,
            itemId: row.id,
            kind: "wallet",
            blob: row.blob,
            keyProvider: options.keyProvider,
          })
          const signed = await signWalletTypedData({
            privateKey: secret.privateKey,
            domain: parsed.data.domain,
            types: parsed.data.types,
            primaryType: parsed.data.primaryType,
            message: parsed.data.message,
          })
          await afterSigning("touch", () =>
            options.repo.touchLastUsed([row.id])
          )
          log({
            event: "vault.wallet.sign_typed_data",
            userId: parsed.data.userId,
            itemId,
            address: signed.address,
            primaryType: parsed.data.primaryType,
          })
          sendJson(res, 200, {
            approvalRequired: false,
            address: signed.address,
            signature: signed.signature,
          })
          return
        }

        const parsed = sendTxSchema.safeParse(rawBody)
        if (!parsed.success) {
          sendJson(res, 400, {
            code: "INVALID_INPUT",
            message: parsed.error.issues[0]?.message ?? "Invalid request",
          })
          return
        }
        const row = await options.repo.getById(parsed.data.userId, itemId)
        if (!row || row.kind !== "wallet") {
          sendJson(res, 404, {
            code: "NOT_FOUND",
            message: "Wallet item not found",
          })
          return
        }
        const meta = row.metaJson as WalletMeta
        const valueWei = parsed.data.valueWei
          ? BigInt(parsed.data.valueWei)
          : BigInt(0)
        if (!resolveChainRpcUrl(parsed.data.chainId)) {
          sendJson(res, 400, {
            code: "INVALID_INPUT",
            message: `No RPC URL configured for chain ${parsed.data.chainId}`,
          })
          return
        }
        const needsApproval =
          !parsed.data.approved &&
          walletNeedsApproval(row.accessPolicy, {
            kind: "transaction",
            data: parsed.data.data,
          })
        const { idempotencyKey } = parsed.data
        const spendId = randomUUID()
        const requestHash = walletSendHash({ ...parsed.data, itemId: row.id })
        const reservation = await options.repo.reserveSpend(
          {
            id: spendId,
            itemId: row.id,
            userId: parsed.data.userId,
            chainId: parsed.data.chainId,
            toAddress: parsed.data.to,
            valueWei: valueWei.toString(),
            idempotencyKey,
            requestHash,
          },
          new Date(Date.now() - DAY_MS),
          (spentLast24hWei) => {
            const policy = checkWalletPolicy({
              allowedChains: meta.allowedChains,
              maxTxValueWei: meta.maxTxValueWei,
              dailySpendLimitWei: meta.dailySpendLimitWei,
              spentLast24hWei,
              chainId: parsed.data.chainId,
              valueWei,
            })
            if (policy.ok && needsApproval) {
              return {
                ok: false,
                code: "APPROVAL_REQUIRED",
                message: "Approval required",
              }
            }
            return policy
          }
        )
        if (reservation.kind === "refused") {
          if (reservation.code === "APPROVAL_REQUIRED") {
            sendJson(res, 200, {
              approvalRequired: true,
              address: meta.address,
              label: row.label,
            })
            return
          }
          sendJson(res, reservation.code === "NOT_FOUND" ? 404 : 403, {
            code: reservation.code,
            message: reservation.message,
          })
          return
        }
        if (reservation.kind === "existing") {
          const { entry } = reservation
          if (entry.requestHash !== requestHash) {
            sendJson(res, 409, {
              code: "WALLET_IDEMPOTENCY_KEY_REUSED",
              message:
                "This idempotencyKey already belongs to a different transaction. Nothing was signed. Use a new key.",
            })
            return
          }
          const abandoned =
            entry.status === "reserved" &&
            Date.now() - entry.createdAt.getTime() > STALE_RESERVATION_MS &&
            (await options.repo.advanceSpend(entry.id, "failed"))
          const status = SEND_STATUS[abandoned ? "failed" : entry.status]
          sendJson(res, 200, {
            approvalRequired: false,
            status,
            replayed: true,
            idempotencyKey,
            from: meta.address,
            nonce: null,
            txHash: entry.txHash,
            signedTransaction: null,
            message: `${SEND_MESSAGES[status]} ${REPLAY_MESSAGE}${status === "sent" || status === "signed" ? SECOND_PAYMENT_MESSAGE : ""}`,
          } satisfies WalletSendOutcome)
          return
        }
        let broadcastHash = null as `0x${string}` | null
        const settle = async (status: SettledSpendStatus, txHash?: string) => {
          if (!(await options.repo.advanceSpend(spendId, status, txHash))) {
            throw new Error(`Spend ${spendId} cannot become ${status}`)
          }
        }
        await options.repo.withSendLock(row.id, async () => {
          try {
            const secret = await decryptVaultSecret<{
              kind: "wallet"
              privateKey: `0x${string}`
            }>({
              userId: parsed.data.userId,
              itemId: row.id,
              kind: "wallet",
              blob: row.blob,
              keyProvider: options.keyProvider,
            })
            const tx = await signOrSendWalletTransaction({
              privateKey: secret.privateKey,
              chainId: parsed.data.chainId,
              to: parsed.data.to,
              valueWei: parsed.data.valueWei,
              data: parsed.data.data,
              broadcast: parsed.data.broadcast,
              onBroadcast: async (txHash) => {
                await settle("broadcasting", txHash)
                broadcastHash = txHash
              },
            })
            const status = tx.txHash ? "sent" : "signed"
            if (status === "signed") await settle("signed")
            else await afterSigning("settle", () => settle("sent"))
            await afterSigning("touch", () =>
              options.repo.touchLastUsed([row.id])
            )
            log({
              event: "vault.wallet.tx",
              userId: parsed.data.userId,
              itemId,
              chainId: parsed.data.chainId,
              status,
              txHash: tx.txHash,
            })
            sendJson(res, 200, {
              approvalRequired: false,
              status,
              replayed: false,
              idempotencyKey,
              from: tx.from,
              nonce: tx.nonce,
              txHash: tx.txHash,
              signedTransaction: tx.signedTransaction,
              message: SEND_MESSAGES[status],
            } satisfies WalletSendOutcome)
          } catch (error) {
            const reason =
              error instanceof BaseError
                ? error.shortMessage
                : "Vault internal error"
            log({
              event: "vault.wallet.tx_error",
              userId: parsed.data.userId,
              itemId,
              chainId: parsed.data.chainId,
              txHash: broadcastHash,
              message:
                error instanceof Error && !(error instanceof BaseError)
                  ? error.message
                  : reason,
            })
            if (broadcastHash) {
              sendJson(res, 200, {
                approvalRequired: false,
                status: "unknown",
                replayed: false,
                idempotencyKey,
                from: meta.address,
                nonce: null,
                txHash: broadcastHash,
                signedTransaction: null,
                message: `${SEND_MESSAGES.unknown} Broadcast error: ${reason}`,
              } satisfies WalletSendOutcome)
              return
            }
            await afterSigning("release", () => settle("failed"))
            sendJson(res, 500, {
              code: "WALLET_SEND_FAILED",
              message: `${SEND_MESSAGES.failed} Reason: ${reason}`,
            })
          }
        })
        return
      }

      sendJson(res, 404, { code: "NOT_FOUND", message: "Route not found" })
    } catch (error) {
      log({
        event: "vault.error",
        path,
        method,
        message:
          error instanceof Error ? error.message : "Vault internal error",
      })
      // viem's full message includes the RPC URL, which can hold an API key.
      sendJson(res, 500, {
        code: "VAULT_INTERNAL_ERROR",
        message:
          error instanceof BaseError
            ? error.shortMessage
            : "Vault internal error",
      })
    }
  })
}
