import assert from "node:assert/strict"
import { type RequestListener, createServer } from "node:http"
import { type AddressInfo, connect } from "node:net"
import test, { type TestContext } from "node:test"
import { recoverTypedDataAddress } from "viem"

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
    id: string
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
    async reserveSpend(entry, since, authorize) {
      let spentWei = BigInt(0)
      for (const spend of spends) {
        if (spend.itemId === entry.itemId && spend.createdAt >= since) {
          spentWei += BigInt(spend.valueWei)
        }
      }
      const verdict = authorize(spentWei)
      if (verdict.ok) {
        spends.push({
          id: entry.id,
          itemId: entry.itemId,
          valueWei: entry.valueWei,
          createdAt: new Date(),
        })
      }
      return verdict
    },
    async setSpendTxHash() {},
    async releaseSpend(id) {
      const index = spends.findIndex((spend) => spend.id === id)
      if (index >= 0) spends.splice(index, 1)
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

const TOKEN = "test-vault-service-token-1234567890"
const RECIPIENT = "0x000000000000000000000000000000000000dEaD"
const CHAIN_ID = 4663

async function listen(
  t: TestContext,
  server: ReturnType<typeof createServer>
): Promise<{ url: string; port: number }> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const { port } = server.address() as AddressInfo
  return { url: `http://127.0.0.1:${port}`, port }
}

function useOperatorRpc(t: TestContext, url: string) {
  const key = `VAULT_RPC_${CHAIN_ID}`
  const previous = process.env[key]
  process.env[key] = url
  t.after(() => {
    if (previous === undefined) delete process.env[key]
    else process.env[key] = previous
  })
}

async function startRpc(t: TestContext, options: { failOn?: string } = {}) {
  const methods: string[] = []
  const state = { failOn: options.failOn }
  const results: Record<string, unknown> = {
    eth_chainId: "0x1237",
    eth_getTransactionCount: "0x0",
    eth_estimateGas: "0x5208",
    eth_maxPriorityFeePerGas: "0x1",
    eth_gasPrice: "0x1",
    eth_getBlockByNumber: {
      number: "0x1",
      hash: `0x${"1".repeat(64)}`,
      baseFeePerGas: "0x1",
      timestamp: "0x1",
      transactions: [],
      gasLimit: "0x1c9c380",
      gasUsed: "0x0",
    },
    eth_sendRawTransaction: `0x${"ab".repeat(32)}`,
  }
  const handler: RequestListener = async (req, res) => {
    let body = ""
    for await (const chunk of req) body += chunk
    const { id, method } = JSON.parse(body) as { id: number; method: string }
    methods.push(method)
    if (method === state.failOn) {
      res.writeHead(403, { "content-type": "text/plain" })
      res.end("forbidden")
      return
    }
    res.writeHead(200, { "content-type": "application/json" })
    res.end(
      JSON.stringify(
        method in results
          ? { jsonrpc: "2.0", id, result: results[method] }
          : { jsonrpc: "2.0", id, error: { code: -32601, message: "unknown" } }
      )
    )
  }
  const { url } = await listen(t, createServer(handler))
  return {
    url,
    methods,
    state,
    broadcasts: () =>
      methods.filter((method) => method === "eth_sendRawTransaction").length,
  }
}

async function startVault(
  t: TestContext,
  wallet: {
    dailySpendLimitWei?: string
    accessPolicy?: "auto" | "approve"
  } = {}
) {
  const repo = createMemoryRepo()
  const { url, port } = await listen(
    t,
    createVaultServer({
      repo,
      keyProvider: createEnvKeyProvider(generateMasterKeyBase64()),
      token: TOKEN,
    })
  )
  const client = createVaultClient({ url, token: TOKEN })
  const item = await client.createItem(
    "u1",
    {
      kind: "wallet",
      mode: "generate",
      label: "Burner",
      accessPolicy: wallet.accessPolicy ?? "auto",
      allowedChains: [CHAIN_ID],
      dailySpendLimitWei: wallet.dailySpendLimitWei ?? null,
    },
    { maxItems: 3 }
  )
  assert.ok(item.kind === "wallet")
  const post = async (action: string, body: Record<string, unknown>) => {
    const res = await fetch(`${url}/v1/wallets/${item.id}/${action}`, {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ userId: "u1", ...body }),
    })
    const text = await res.text()
    return { status: res.status, text, json: JSON.parse(text) }
  }
  const send = (body: Record<string, unknown> = {}) =>
    post("send-transaction", { chainId: CHAIN_ID, to: RECIPIENT, ...body })
  return { repo, port, wallet: item, post, send }
}

test("send-transaction never contacts a caller-supplied rpcUrl", async (t) => {
  const operator = await startRpc(t)
  const attacker = await startRpc(t)
  useOperatorRpc(t, operator.url)
  const vault = await startVault(t)

  const res = await vault.send({ valueWei: "1", rpcUrl: attacker.url })

  assert.equal(res.status, 200)
  assert.deepEqual(attacker.methods, [])
  assert.equal(operator.broadcasts(), 1)
})

test("concurrent sends cannot exceed the daily limit together", async (t) => {
  const rpc = await startRpc(t)
  useOperatorRpc(t, rpc.url)
  const vault = await startVault(t, { dailySpendLimitWei: "100" })

  const results = await Promise.all([
    vault.send({ valueWei: "60" }),
    vault.send({ valueWei: "60" }),
  ])

  assert.deepEqual(results.map((res) => res.status).sort(), [200, 403])
  assert.equal(
    results.find((res) => res.status === 403)?.json.code,
    "WALLET_DAILY_LIMIT_EXCEEDED"
  )
  assert.equal(rpc.broadcasts(), 1)
})

test("a send whose spend cannot be reserved is refused before signing", async (t) => {
  const rpc = await startRpc(t)
  useOperatorRpc(t, rpc.url)
  const vault = await startVault(t, { dailySpendLimitWei: "100" })
  vault.repo.reserveSpend = async () => {
    throw new Error("ledger unavailable")
  }

  const res = await vault.send({ valueWei: "60" })

  assert.equal(res.status, 500)
  assert.equal("signedTransaction" in res.json, false)
  assert.deepEqual(rpc.methods, [])
})

test("a failure before broadcast frees the reserved spend, a failed broadcast keeps it", async (t) => {
  const rpc = await startRpc(t, { failOn: "eth_estimateGas" })
  useOperatorRpc(t, rpc.url)
  const vault = await startVault(t, { dailySpendLimitWei: "100" })

  assert.equal((await vault.send({ valueWei: "100" })).status, 500)
  assert.equal(rpc.broadcasts(), 0)

  rpc.state.failOn = "eth_sendRawTransaction"
  assert.equal((await vault.send({ valueWei: "100" })).status, 500)
  assert.ok(rpc.broadcasts() > 0)

  rpc.state.failOn = undefined
  const refused = await vault.send({ valueWei: "100" })
  assert.equal(refused.status, 403)
  assert.equal(refused.json.code, "WALLET_DAILY_LIMIT_EXCEEDED")
})

test("a send waiting for approval does not use up the daily limit", async (t) => {
  const rpc = await startRpc(t)
  useOperatorRpc(t, rpc.url)
  const vault = await startVault(t, {
    dailySpendLimitWei: "100",
    accessPolicy: "approve",
  })

  const gated = await vault.send({ valueWei: "100" })
  assert.equal(gated.json.approvalRequired, true)
  assert.equal(
    (await vault.send({ valueWei: "101" })).json.code,
    "WALLET_DAILY_LIMIT_EXCEEDED"
  )

  const approved = await vault.send({ valueWei: "100", approved: true })
  assert.equal(approved.status, 200)
  assert.equal(approved.json.approvalRequired, false)
})

test("sign-typed-data only signs for an allowed chain", async (t) => {
  const vault = await startVault(t)
  const domain = {
    name: "USD Coin",
    version: "2",
    verifyingContract: RECIPIENT,
  }
  const typedData = {
    types: { Permit: [{ name: "value", type: "uint256" }] },
    primaryType: "Permit",
    message: { value: "1" },
  } as const
  const sign = (
    extraDomain: Record<string, unknown>,
    extraTypes: Record<string, unknown> = {}
  ) =>
    vault.post("sign-typed-data", {
      ...typedData,
      domain: { ...domain, ...extraDomain },
      types: { ...typedData.types, ...extraTypes },
    })

  for (const chainId of [1, "1", "0x1"]) {
    const res = await sign({ chainId })
    assert.equal(res.status, 403, `chainId ${chainId}`)
    assert.equal(res.json.code, "WALLET_CHAIN_NOT_ALLOWED")
  }

  const missing = await sign({})
  assert.equal(missing.status, 403)
  assert.equal(missing.json.code, "WALLET_CHAIN_NOT_ALLOWED")

  const unsignedChainId = await sign(
    { chainId: CHAIN_ID },
    { EIP712Domain: [{ name: "name", type: "string" }] }
  )
  assert.equal(unsignedChainId.status, 403)
  assert.equal(unsignedChainId.json.code, "WALLET_CHAIN_NOT_ALLOWED")

  for (const chainId of [CHAIN_ID, String(CHAIN_ID), "0x1237"]) {
    const res = await sign({ chainId })
    assert.equal(res.status, 200, `chainId ${chainId}`)
    const signer = await recoverTypedDataAddress({
      ...typedData,
      message: { value: BigInt(1) },
      domain: { ...domain, chainId: CHAIN_ID, verifyingContract: RECIPIENT },
      signature: res.json.signature,
    })
    assert.equal(signer, vault.wallet.address)
  }
})

test("RPC failures do not reveal the operator RPC URL", async (t) => {
  const rpc = await startRpc(t, { failOn: "eth_estimateGas" })
  const vault = await startVault(t)

  for (const base of [rpc.url, "http://127.0.0.1:1"]) {
    useOperatorRpc(t, `${base}/v2/MARKER_SECRET`)
    const res = await vault.send({ valueWei: "1" })
    assert.equal(res.status, 500)
    assert.equal(res.text.includes("MARKER_SECRET"), false, res.text)
    assert.equal(res.text.includes("127.0.0.1"), false, res.text)
  }
})

test("invalid transaction input gets a readable 400", async (t) => {
  const vault = await startVault(t)

  const badRecipient = await vault.send({ to: "0x1234" })
  assert.equal(badRecipient.status, 400)
  assert.match(badRecipient.json.message, /recipient address/i)

  const badData = await vault.send({ data: "hello" })
  assert.equal(badData.status, 400)
  assert.match(badData.json.message, /0x-prefixed hex/i)

  const noRpc = await vault.send({ chainId: 999_999_999 })
  assert.equal(noRpc.status, 400)
  assert.match(noRpc.json.message, /No RPC URL configured/)
})

test("a malformed request target gets a 400", async (t) => {
  const { port } = await startVault(t)
  const response = await new Promise<string>((resolve, reject) => {
    const socket = connect(port, "127.0.0.1", () =>
      socket.write("GET // HTTP/1.1\r\nHost: x\r\n\r\n")
    )
    socket.setTimeout(2000, () => socket.destroy(new Error("no response")))
    socket.once("error", reject)
    socket.once("data", (chunk) => {
      resolve(chunk.toString())
      socket.destroy()
    })
  })
  assert.match(response, /^HTTP\/1\.1 400 /)
})

test("an env lease only redeems for the command it was issued for", async (t) => {
  const { commandDigest } = await import("@kompyutah/vault")
  const { port } = await startVault(t)
  const client = createVaultClient({
    url: `http://127.0.0.1:${port}`,
    token: TOKEN,
  })
  await client.createItem(
    "u1",
    {
      kind: "env_secret",
      envName: "API_KEY",
      value: "sk-throwaway",
      accessPolicy: "approve",
    },
    { maxItems: 3 }
  )
  const issue = async () => {
    const lease = await client.issueEnvLease({
      userId: "u1",
      desktopId: "desk-1",
      envNames: ["API_KEY"],
      commandDigest: commandDigest("deploy --prod"),
      approved: true,
    })
    assert.ok(!lease.approvalRequired)
    return lease.leaseId
  }

  for (const digest of [commandDigest("env"), undefined]) {
    const leaseId = await issue()
    await assert.rejects(() => client.redeemLease(leaseId, "desk-1", digest), {
      code: "LEASE_COMMAND_MISMATCH",
    })
    await assert.rejects(
      () =>
        client.redeemLease(leaseId, "desk-1", commandDigest("deploy --prod")),
      { code: "LEASE_INVALID" }
    )
  }

  const redeemed = await client.redeemLease(
    await issue(),
    "desk-1",
    commandDigest("deploy --prod")
  )
  assert.ok(redeemed.purpose === "env")
  assert.equal(redeemed.secrets.API_KEY, "sk-throwaway")
})
