import assert from "node:assert/strict"
import type { AddressInfo } from "node:net"
import test from "node:test"

import {
  createEnvKeyProvider,
  createVaultClient,
  generateMasterKeyBase64,
} from "@kompyutah/vault"

import { createVaultServer } from "./server"
import type { StoredVaultItem, VaultRepository } from "./repo"

function createMemoryRepo(): VaultRepository {
  const items = new Map<string, StoredVaultItem>()
  const spends: Array<{
    itemId: string
    valueWei: string
    createdAt: Date
  }> = []

  return {
    async listByUser(userId) {
      return Array.from(items.values()).filter((i) => i.userId === userId)
    },
    async getById(userId, id) {
      const item = items.get(id)
      return item && item.userId === userId ? item : null
    },
    async getEnvSecretsByNames(userId, envNames) {
      const wanted = new Set(envNames)
      return Array.from(items.values()).filter(
        (i) =>
          i.userId === userId &&
          i.kind === "env_secret" &&
          i.envName &&
          wanted.has(i.envName)
      )
    },
    async createWithCap(record, maxItems) {
      const userItems = Array.from(items.values()).filter(
        (i) => i.userId === record.userId
      )
      if (userItems.length >= maxItems) return { ok: false, code: "CAP" }
      if (
        record.kind === "env_secret" &&
        userItems.some((i) => i.envName === record.envName)
      ) {
        return { ok: false, code: "DUP" }
      }
      const now = new Date()
      const stored: StoredVaultItem = {
        ...record,
        lastUsedAt: null,
        createdAt: now,
        updatedAt: now,
      }
      items.set(stored.id, stored)
      return { ok: true, item: stored }
    },
    async update(userId, id, patch) {
      const existing = items.get(id)
      if (!existing || existing.userId !== userId) {
        return { ok: false, code: "NOT_FOUND" }
      }
      const next: StoredVaultItem = {
        ...existing,
        ...(patch.label !== undefined ? { label: patch.label } : {}),
        ...(patch.hints !== undefined ? { hints: patch.hints } : {}),
        ...(patch.accessPolicy !== undefined
          ? { accessPolicy: patch.accessPolicy }
          : {}),
        ...(patch.envName !== undefined ? { envName: patch.envName } : {}),
        ...(patch.metaJson !== undefined ? { metaJson: patch.metaJson } : {}),
        ...(patch.blob !== undefined ? { blob: patch.blob } : {}),
        updatedAt: new Date(),
      }
      items.set(id, next)
      return { ok: true, item: next }
    },
    async delete(userId, id) {
      const existing = items.get(id)
      if (!existing || existing.userId !== userId) return false
      items.delete(id)
      return true
    },
    async touchLastUsed(ids) {
      const now = new Date()
      for (const id of ids) {
        const existing = items.get(id)
        if (existing) existing.lastUsedAt = now
      }
    },
    async recordSpend(entry) {
      spends.push({
        itemId: entry.itemId,
        valueWei: entry.valueWei,
        createdAt: new Date(),
      })
    },
    async sumSpendSince(itemId, since) {
      let total = BigInt(0)
      for (const spend of spends) {
        if (spend.itemId === itemId && spend.createdAt >= since) {
          total += BigInt(spend.valueWei)
        }
      }
      return total
    },
  }
}

test("apps/vault enforces auth, write-only CRUD, caps, single-use leases, and wallet signing", async () => {
  const token = "test-vault-service-token-1234567890"
  const server = createVaultServer({
    repo: createMemoryRepo(),
    keyProvider: createEnvKeyProvider(generateMasterKeyBase64()),
    token,
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const port = (server.address() as AddressInfo).port
  const url = `http://127.0.0.1:${port}`

  try {
    const health = await fetch(`${url}/healthz`)
    assert.equal(health.status, 200)

    const unauth = await fetch(`${url}/v1/users/u1/items`)
    assert.equal(unauth.status, 401)

    const client = createVaultClient({ url, token })

    // Create 3 items (Free cap = 3)
    const secret = await client.createItem(
      "u1",
      {
        kind: "env_secret",
        envName: "OPENAI_API_KEY",
        value: "sk-live-secret-9999",
        accessPolicy: "auto",
      },
      { maxItems: 3 }
    )
    assert.equal("value" in secret, false)

    const login = await client.createItem(
      "u1",
      {
        kind: "login",
        websites: ["https://coolify.lalalai.xyz/login"],
        username: "agent@kompyutah.com",
        password: "super-password-1234",
        accessPolicy: "approve",
      },
      { maxItems: 3 }
    )
    assert.equal("password" in login, false)

    const wallet = await client.createItem(
      "u1",
      {
        kind: "wallet",
        mode: "generate",
        label: "Agent Burner",
        accessPolicy: "approve",
        allowedChains: [4663],
        maxTxValueWei: "1000",
        dailySpendLimitWei: "2000",
      },
      { maxItems: 3 }
    )
    assert.equal(wallet.kind, "wallet")
    assert.equal("privateKey" in wallet, false)

    // 4th item hits cap
    await assert.rejects(
      () =>
        client.createItem(
          "u1",
          {
            kind: "env_secret",
            envName: "SECOND_KEY",
            value: "value-2",
            accessPolicy: "auto",
          },
          { maxItems: 3 }
        ),
      /limit reached/i
    )

    // Single-use env lease
    const lease = await client.issueEnvLease({
      userId: "u1",
      desktopId: "desk-1",
      envNames: ["OPENAI_API_KEY"],
    })
    assert.equal(lease.approvalRequired, false)
    if (!lease.approvalRequired) {
      const redeemed = await client.redeemLease(lease.leaseId, "desk-1")
      assert.equal(redeemed.purpose, "env")
      if (redeemed.purpose === "env") {
        assert.equal(redeemed.secrets.OPENAI_API_KEY, "sk-live-secret-9999")
      }
      // Second redemption must fail
      await assert.rejects(() => client.redeemLease(lease.leaseId, "desk-1"))
    }

    // Login with approve policy requires approval first
    const loginGated = await client.issueLoginLease({
      userId: "u1",
      desktopId: "desk-1",
      itemId: login.id,
    })
    assert.equal(loginGated.approvalRequired, true)

    // Wallet sign requires approval first, then signs cleanly
    const signGated = await client.signMessage({
      userId: "u1",
      itemId: wallet.id,
      message: "sign me",
    })
    assert.equal(signGated.approvalRequired, true)

    const signed = await client.signMessage({
      userId: "u1",
      itemId: wallet.id,
      message: "sign me",
      approved: true,
    })
    assert.equal(signed.approvalRequired, false)
    if (!signed.approvalRequired && wallet.kind === "wallet") {
      assert.equal(signed.address, wallet.address)
      assert.ok(signed.signature.startsWith("0x"))
    }

    // Disallowed chain rejected
    await assert.rejects(
      () =>
        client.sendTransaction({
          userId: "u1",
          itemId: wallet.id,
          chainId: 1,
          to: wallet.kind === "wallet" ? wallet.address : "0x0",
          valueWei: "100",
          approved: true,
        }),
      /not allowed/i
    )
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})
