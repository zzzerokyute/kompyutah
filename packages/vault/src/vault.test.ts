import assert from "node:assert/strict"
import test from "node:test"

import {
  createEnvKeyProvider,
  createVaultTransitKeyProvider,
  decryptVaultSecret,
  encryptVaultSecret,
  generateMasterKeyBase64,
} from "./crypto"
import { matchesLoginWebsites, normalizeWebsiteHost } from "./domain-match"
import { redactSecrets } from "./redact"
import {
  checkWalletPolicy,
  deriveEvmAddress,
  generateEvmWallet,
  signOrSendWalletTransaction,
  signWalletMessage,
  signWalletTypedData,
} from "./wallet"

test("envelope crypto round-trip and AAD tampering rejection", async () => {
  const keyProvider = createEnvKeyProvider(generateMasterKeyBase64())
  const blob = await encryptVaultSecret({
    userId: "user-1",
    itemId: "item-1",
    kind: "env_secret",
    payload: { kind: "env_secret", value: "sk-super-secret-value" },
    keyProvider,
  })

  const decrypted = await decryptVaultSecret({
    userId: "user-1",
    itemId: "item-1",
    kind: "env_secret",
    blob,
    keyProvider,
  })
  assert.deepEqual(decrypted, {
    kind: "env_secret",
    value: "sk-super-secret-value",
  })

  await assert.rejects(() =>
    decryptVaultSecret({
      userId: "user-2",
      itemId: "item-1",
      kind: "env_secret",
      blob,
      keyProvider,
    })
  )

  await assert.rejects(() =>
    decryptVaultSecret({
      userId: "user-1",
      itemId: "item-1",
      kind: "login",
      blob,
      keyProvider,
    })
  )
})

test("createEnvKeyProvider rejects wrong key length", () => {
  assert.throws(() =>
    createEnvKeyProvider(Buffer.from("short").toString("base64"))
  )
})

test("VaultTransitKeyProvider wraps and unwraps DEK via HTTP", async () => {
  const calls: Array<{ url: string; token: string | null }> = []
  const provider = createVaultTransitKeyProvider({
    addr: "http://vault.internal:8200",
    token: "tok-test",
    keyName: "kompyutah-vault",
    fetchImpl: async (input, init) => {
      const url = String(input)
      const headers = new Headers(init?.headers)
      calls.push({ url, token: headers.get("X-Vault-Token") })
      const body = JSON.parse(String(init?.body)) as {
        plaintext?: string
        ciphertext?: string
      }
      if (url.includes("/encrypt/")) {
        return new Response(
          JSON.stringify({
            data: { ciphertext: `vault:v1:${body.plaintext}` },
          }),
          { status: 200 }
        )
      }
      return new Response(
        JSON.stringify({
          data: {
            plaintext: body.ciphertext?.replace(/^vault:v1:/, "") ?? "",
          },
        }),
        { status: 200 }
      )
    },
  })

  const blob = await encryptVaultSecret({
    userId: "u1",
    itemId: "i1",
    kind: "login",
    payload: { kind: "login", password: "correct horse battery staple" },
    keyProvider: provider,
  })
  assert.equal(blob.kekId, "transit:transit/kompyutah-vault")
  assert.ok(blob.wrappedDek.startsWith("vault:v1:"))

  const out = await decryptVaultSecret<{ kind: "login"; password: string }>({
    userId: "u1",
    itemId: "i1",
    kind: "login",
    blob,
    keyProvider: provider,
  })
  assert.equal(out.password, "correct horse battery staple")
  assert.equal(calls.length, 2)
  assert.equal(calls[0]?.token, "tok-test")
})

test("domain matching enforces HTTPS except localhost and exact hosts", () => {
  assert.equal(
    normalizeWebsiteHost("https://Coolify.Lalalai.XYZ/login?next=/"),
    "coolify.lalalai.xyz"
  )
  assert.throws(() => normalizeWebsiteHost("*.example.com"))

  assert.deepEqual(
    matchesLoginWebsites("https://www.example.com/signin", ["example.com"]),
    { ok: true, host: "www.example.com" }
  )
  assert.equal(
    matchesLoginWebsites("http://example.com/signin", ["example.com"]).ok,
    false
  )
  assert.equal(
    matchesLoginWebsites("http://localhost:3000/auth", ["localhost"]).ok,
    true
  )
  assert.equal(
    matchesLoginWebsites("https://evil.example.com/signin", ["example.com"]).ok,
    false
  )
})

test("redactSecrets strips raw, base64, and URL-encoded forms", () => {
  const secret = "sk_test_1234/abc+def="
  const b64 = Buffer.from(secret, "utf8").toString("base64")
  const enc = encodeURIComponent(secret)
  const text = `raw=${secret} b64=${b64} enc=${enc}`
  const redacted = redactSecrets(text, [{ name: "API_KEY", value: secret }])
  assert.equal(
    redacted,
    "raw=[REDACTED:API_KEY] b64=[REDACTED:API_KEY] enc=[REDACTED:API_KEY]"
  )
})

test("wallet generation, derivation, policy checks, and signing", async () => {
  const wallet = generateEvmWallet()
  assert.equal(deriveEvmAddress(wallet.privateKey), wallet.address)

  assert.equal(
    checkWalletPolicy({
      allowedChains: [4663],
      maxTxValueWei: "1000",
      dailySpendLimitWei: "2000",
      spentLast24hWei: BigInt(500),
      chainId: 4663,
      valueWei: BigInt(1000),
    }).ok,
    true
  )
  assert.equal(
    checkWalletPolicy({
      allowedChains: [4663],
      maxTxValueWei: "1000",
      dailySpendLimitWei: "2000",
      spentLast24hWei: BigInt(500),
      chainId: 1,
      valueWei: BigInt(100),
    }).ok,
    false
  )
  assert.equal(
    checkWalletPolicy({
      allowedChains: [4663],
      maxTxValueWei: "1000",
      dailySpendLimitWei: "2000",
      spentLast24hWei: BigInt(1500),
      chainId: 4663,
      valueWei: BigInt(600),
    }).ok,
    false
  )

  const msg = await signWalletMessage({
    privateKey: wallet.privateKey,
    message: "hello kompyutah",
  })
  assert.equal(msg.address, wallet.address)
  assert.ok(msg.signature.startsWith("0x"))

  const typed = await signWalletTypedData({
    privateKey: wallet.privateKey,
    domain: { name: "Test", version: "1", chainId: 4663 },
    types: { Mail: [{ name: "contents", type: "string" }] },
    primaryType: "Mail",
    message: { contents: "hi" },
  })
  assert.equal(typed.address, wallet.address)
  assert.ok(typed.signature.startsWith("0x"))

  const offlineTx = await signOrSendWalletTransaction({
    privateKey: wallet.privateKey,
    chainId: 4663,
    to: wallet.address,
    valueWei: "100",
    broadcast: false,
    nonce: 0,
    gas: "21000",
    maxFeePerGas: "1000000000",
    maxPriorityFeePerGas: "1000000",
  })
  assert.equal(offlineTx.from, wallet.address)
  assert.equal(offlineTx.txHash, null)
  assert.ok(offlineTx.signedTransaction.startsWith("0x"))
})
