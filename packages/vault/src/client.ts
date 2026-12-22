import type {
  CreateVaultItemInput,
  PatchVaultItemInput,
  PublicEnvSecretItem,
  PublicLoginItem,
  PublicVaultItem,
  RedeemedLease,
  VaultItemKind,
  VaultListResponse,
} from "./types"

export class VaultClientError extends Error {
  readonly status: number
  readonly code: string

  constructor(message: string, status: number, code = "VAULT_ERROR") {
    super(message)
    this.name = "VaultClientError"
    this.status = status
    this.code = code
  }
}

export type VaultClient = {
  listItems(
    userId: string,
    filter?: { kind?: VaultItemKind; query?: string; domain?: string }
  ): Promise<VaultListResponse>
  createItem(
    userId: string,
    input: CreateVaultItemInput,
    options: { maxItems: number }
  ): Promise<PublicVaultItem>
  updateItem(
    userId: string,
    id: string,
    patch: PatchVaultItemInput
  ): Promise<PublicVaultItem>
  deleteItem(userId: string, id: string): Promise<boolean>
  issueEnvLease(input: {
    userId: string
    desktopId: string
    envNames: string[]
    commandDigest?: string
    approved?: boolean
  }): Promise<
    | {
        approvalRequired: true
        items: Array<{
          id: string
          envName: string
          label: string
          accessPolicy: string
        }>
      }
    | {
        approvalRequired: false
        leaseId: string
        expiresAt: string
        items: PublicEnvSecretItem[]
      }
  >
  issueLoginLease(input: {
    userId: string
    desktopId: string
    itemId: string
    approved?: boolean
  }): Promise<
    | {
        approvalRequired: true
        item: PublicLoginItem
      }
    | {
        approvalRequired: false
        leaseId: string
        expiresAt: string
        item: PublicLoginItem
      }
  >
  redeemLease(
    leaseId: string,
    desktopId: string,
    commandDigest?: string
  ): Promise<RedeemedLease>
  signMessage(input: {
    userId: string
    itemId: string
    message: string
    approved?: boolean
  }): Promise<
    | { approvalRequired: true; address: `0x${string}`; label: string }
    | {
        approvalRequired: false
        address: `0x${string}`
        signature: `0x${string}`
      }
  >
  signTypedData(input: {
    userId: string
    itemId: string
    domain: Record<string, unknown>
    types: Record<string, unknown>
    primaryType: string
    message: Record<string, unknown>
    approved?: boolean
  }): Promise<
    | { approvalRequired: true; address: `0x${string}`; label: string }
    | {
        approvalRequired: false
        address: `0x${string}`
        signature: `0x${string}`
      }
  >
  sendTransaction(input: {
    userId: string
    itemId: string
    chainId: number
    to: string
    valueWei?: string
    data?: string
    broadcast?: boolean
    approved?: boolean
  }): Promise<
    | { approvalRequired: true; address: `0x${string}`; label: string }
    | {
        approvalRequired: false
        from: `0x${string}`
        nonce: number
        txHash: `0x${string}` | null
        signedTransaction: `0x${string}`
      }
  >
}

export function createVaultClient(config: {
  url: string
  token: string
  timeoutMs?: number
}): VaultClient {
  const base = config.url.trim().replace(/\/+$/, "")
  const token = config.token.trim()
  const timeoutMs = config.timeoutMs ?? 15_000

  async function request<T>(
    method: string,
    path: string,
    body?: unknown
  ): Promise<T> {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    })

    const text = await res.text()
    let data: unknown = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        data = { message: text }
      }
    }

    if (!res.ok) {
      const record =
        data && typeof data === "object"
          ? (data as { message?: string; code?: string })
          : {}
      throw new VaultClientError(
        record.message || `Vault request failed (${res.status})`,
        res.status,
        record.code || "VAULT_ERROR"
      )
    }

    return data as T
  }

  return {
    listItems(userId, filter) {
      const params = new URLSearchParams()
      if (filter?.kind) params.set("kind", filter.kind)
      if (filter?.query) params.set("query", filter.query)
      if (filter?.domain) params.set("domain", filter.domain)
      const qs = params.toString()
      return request<VaultListResponse>(
        "GET",
        `/v1/users/${encodeURIComponent(userId)}/items${qs ? `?${qs}` : ""}`
      )
    },
    async createItem(userId, input, options) {
      const res = await request<{ item: PublicVaultItem }>(
        "POST",
        `/v1/users/${encodeURIComponent(userId)}/items`,
        { ...input, maxItems: options.maxItems }
      )
      return res.item
    },
    async updateItem(userId, id, patch) {
      const res = await request<{ item: PublicVaultItem }>(
        "PATCH",
        `/v1/users/${encodeURIComponent(userId)}/items/${encodeURIComponent(id)}`,
        patch
      )
      return res.item
    },
    async deleteItem(userId, id) {
      const res = await request<{ deleted: boolean }>(
        "DELETE",
        `/v1/users/${encodeURIComponent(userId)}/items/${encodeURIComponent(id)}`
      )
      return res.deleted
    },
    issueEnvLease(input) {
      return request("POST", "/v1/leases/env", input)
    },
    issueLoginLease(input) {
      return request("POST", "/v1/leases/login", input)
    },
    redeemLease(leaseId, desktopId, commandDigest) {
      return request<RedeemedLease>(
        "POST",
        `/v1/leases/${encodeURIComponent(leaseId)}/redeem`,
        { desktopId, commandDigest }
      )
    },
    signMessage(input) {
      const { itemId, ...rest } = input
      return request(
        "POST",
        `/v1/wallets/${encodeURIComponent(itemId)}/sign-message`,
        rest
      )
    },
    signTypedData(input) {
      const { itemId, ...rest } = input
      return request(
        "POST",
        `/v1/wallets/${encodeURIComponent(itemId)}/sign-typed-data`,
        rest
      )
    },
    sendTransaction(input) {
      const { itemId, ...rest } = input
      return request(
        "POST",
        `/v1/wallets/${encodeURIComponent(itemId)}/send-transaction`,
        rest
      )
    },
  }
}
