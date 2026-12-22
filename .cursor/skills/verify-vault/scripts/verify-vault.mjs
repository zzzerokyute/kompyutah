import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"
import pg from "pg"

import {
  createVaultClient,
  createVaultTransitKeyProvider,
  decryptVaultSecret,
  encryptVaultSecret,
  generateEvmWallet,
} from "../../../../packages/vault/src/index.ts"

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const REPO = path.resolve(SKILL, "../../..")
const requireFromVault = createRequire(
  path.join(REPO, "packages", "vault", "package.json")
)
const { recoverMessageAddress, recoverTypedDataAddress } =
  requireFromVault("viem")
const stamp = new Date().toISOString().replace(/[:.]/g, "-")
const outDir = path.join(SKILL, "artifacts", "e2e", stamp)
mkdirSync(outDir, { recursive: true })

const logFile = path.join(outDir, "steps.log")
const checks = []

function step(name, detail = "") {
  const line = `${new Date().toISOString()} OK ${name}${detail ? ` — ${detail}` : ""}`
  console.log(line)
  appendFileSync(logFile, `${line}\n`)
  checks.push({ name, ok: true, detail })
}

function skipStep(name, detail) {
  const line = `${new Date().toISOString()} SKIP ${name} — ${detail}`
  console.log(line)
  appendFileSync(logFile, `${line}\n`)
  checks.push({ name, ok: true, skipped: true, detail })
}

const vaultUrl = (
  process.env.VAULT_SERVICE_URL || "http://127.0.0.1:3012"
).replace(/\/+$/, "")
const vaultToken = process.env.VAULT_SERVICE_TOKEN || ""
const dbUrl = process.env.DATABASE_URL || ""
const hvAddr = (process.env.VAULT_ADDR || "http://127.0.0.1:8200").replace(
  /\/+$/,
  ""
)
const hvToken = process.env.VAULT_TOKEN || "kompyutah-dev"

assert.ok(vaultToken, "VAULT_SERVICE_TOKEN is required")
assert.ok(dbUrl, "DATABASE_URL is required")

const pool = new pg.Pool({ connectionString: dbUrl })
const userId = `vault-e2e-${randomUUID()}`
const client = createVaultClient({ url: vaultUrl, token: vaultToken })

let verdict = "FAIL"
let failure = null

try {
  // 1. Auth rejection
  const unauthRes = await fetch(`${vaultUrl}/v1/users/${userId}/items`)
  assert.equal(unauthRes.status, 401)
  const wrongTokRes = await fetch(`${vaultUrl}/v1/users/${userId}/items`, {
    headers: { Authorization: "Bearer wrong-token" },
  })
  assert.equal(wrongTokRes.status, 401)
  step("auth_gate", "missing and wrong tokens returned 401")

  await pool.query(
    `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at) VALUES ($1, $2, $3, false, now(), now())`,
    [userId, "Vault E2E", `${userId}@example.local`]
  )

  // 2. Write-only CRUD + Free cap (3) + duplicate env
  const secretValue = `sk-e2e-${randomUUID()}`
  const loginPassword = `pw-e2e-${randomUUID()}`
  const secret = await client.createItem(
    userId,
    {
      kind: "env_secret",
      envName: "E2E_API_KEY",
      label: "E2E Key",
      value: secretValue,
      accessPolicy: "auto",
    },
    { maxItems: 3 }
  )
  assert.equal("value" in secret, false)

  await assert.rejects(
    () =>
      client.createItem(
        userId,
        {
          kind: "env_secret",
          envName: "E2E_API_KEY",
          value: "dup",
          accessPolicy: "auto",
        },
        { maxItems: 3 }
      ),
    (err) => err.status === 409 && err.code === "VAULT_DUPLICATE_ENV"
  )

  const login = await client.createItem(
    userId,
    {
      kind: "login",
      websites: ["https://Example.COM/login"],
      username: "agent@example.com",
      password: loginPassword,
      accessPolicy: "approve",
    },
    { maxItems: 3 }
  )
  assert.equal("password" in login, false)

  const genWallet = await client.createItem(
    userId,
    {
      kind: "wallet",
      mode: "generate",
      label: "Generated Agent Wallet",
      allowedChains: [4663],
      maxTxValueWei: "1000",
      dailySpendLimitWei: "2000",
      accessPolicy: "approve",
    },
    { maxItems: 3 }
  )
  assert.equal(genWallet.kind, "wallet")
  assert.equal("privateKey" in genWallet, false)

  await assert.rejects(
    () =>
      client.createItem(
        userId,
        {
          kind: "env_secret",
          envName: "OVER_CAP",
          value: "nope",
          accessPolicy: "auto",
        },
        { maxItems: 3 }
      ),
    (err) => err.status === 403 && err.code === "VAULT_LIMIT_REACHED"
  )
  step("crud_cap_and_dup", "3 items saved, dup 409, 4th item 403")

  // Rotate secret via PATCH
  const rotatedValue = `sk-rotated-${randomUUID()}`
  await client.updateItem(userId, secret.id, { value: rotatedValue })
  const listed = await client.listItems(userId)
  assert.equal(listed.counts.all, 3)
  const listedJson = JSON.stringify(listed)
  assert.equal(listedJson.includes(secretValue), false)
  assert.equal(listedJson.includes(rotatedValue), false)
  assert.equal(listedJson.includes(loginPassword), false)
  step(
    "rotate_write_only",
    "PATCH rotated secret; list returned zero plaintext"
  )

  // 3. Verify Postgres stores zero plaintext
  const dbRows = await pool.query(
    `SELECT kind, label, hints, meta_json, secret_ciphertext FROM vault_item WHERE user_id = $1`,
    [userId]
  )
  assert.equal(dbRows.rows.length, 3)
  const dump = JSON.stringify(dbRows.rows)
  assert.equal(dump.includes(rotatedValue), false)
  assert.equal(dump.includes(loginPassword), false)
  step("postgres_encrypted", "zero plaintext found in vault_item rows")

  // 4. Single-use env & login leases
  const envLease = await client.issueEnvLease({
    userId,
    desktopId: "desk-e2e-1",
    envNames: ["E2E_API_KEY"],
  })
  assert.equal(envLease.approvalRequired, false)
  await assert.rejects(
    () => client.redeemLease(envLease.leaseId, "desk-wrong"),
    (err) => err.status === 404
  )
  const envLease2 = await client.issueEnvLease({
    userId,
    desktopId: "desk-e2e-1",
    envNames: ["E2E_API_KEY"],
  })
  const redeemed = await client.redeemLease(envLease2.leaseId, "desk-e2e-1")
  assert.equal(redeemed.secrets.E2E_API_KEY, rotatedValue)
  await assert.rejects(
    () => client.redeemLease(envLease2.leaseId, "desk-e2e-1"),
    (err) => err.status === 404
  )

  const gatedLogin = await client.issueLoginLease({
    userId,
    desktopId: "desk-e2e-1",
    itemId: login.id,
  })
  assert.equal(gatedLogin.approvalRequired, true)
  const approvedLogin = await client.issueLoginLease({
    userId,
    desktopId: "desk-e2e-1",
    itemId: login.id,
    approved: true,
  })
  assert.equal(approvedLogin.approvalRequired, false)
  const redeemedLogin = await client.redeemLease(
    approvedLogin.leaseId,
    "desk-e2e-1"
  )
  assert.equal(redeemedLogin.password, loginPassword)
  step("single_use_leases", "wrong desktop 404, replay 404, approval gated")

  // 5. Wallet signing & recovery (generate + import)
  const msg = "kompyutah vault e2e sign"
  const gatedSig = await client.signMessage({
    userId,
    itemId: genWallet.id,
    message: msg,
  })
  assert.equal(gatedSig.approvalRequired, true)
  const sig = await client.signMessage({
    userId,
    itemId: genWallet.id,
    message: msg,
    approved: true,
  })
  assert.equal(sig.approvalRequired, false)
  const recoveredMsgAddr = await recoverMessageAddress({
    message: msg,
    signature: sig.signature,
  })
  assert.equal(recoveredMsgAddr, genWallet.address)

  const typedDomain = { name: "KompyutahVault", version: "1", chainId: 4663 }
  const typedTypes = { Permit: [{ name: "nonce", type: "uint256" }] }
  const typedMsg = { nonce: BigInt(7) }
  const typed = await client.signTypedData({
    userId,
    itemId: genWallet.id,
    domain: typedDomain,
    types: typedTypes,
    primaryType: "Permit",
    message: { nonce: "7" },
    approved: true,
  })
  const recoveredTypedAddr = await recoverTypedDataAddress({
    domain: typedDomain,
    types: typedTypes,
    primaryType: "Permit",
    message: typedMsg,
    signature: typed.signature,
  })
  assert.equal(recoveredTypedAddr, genWallet.address)
  step("wallet_sign_recover", "EIP-191 and EIP-712 recovered to wallet address")

  // Import mode check (delete generated wallet first to stay within cap 3)
  await client.deleteItem(userId, genWallet.id)
  const importedKey = generateEvmWallet()
  const impWallet = await client.createItem(
    userId,
    {
      kind: "wallet",
      mode: "import",
      privateKey: importedKey.privateKey,
      label: "Imported Wallet",
      allowedChains: [4663],
      maxTxValueWei: "1000",
      dailySpendLimitWei: "2000",
      accessPolicy: "approve",
    },
    { maxItems: 3 }
  )
  assert.equal(impWallet.address, importedKey.address)
  const impDb = await pool.query(
    `SELECT secret_ciphertext FROM vault_item WHERE id = $1`,
    [impWallet.id]
  )
  assert.equal(
    JSON.stringify(impDb.rows).includes(importedKey.privateKey),
    false
  )

  // 6. Transaction policy enforcement + spend log
  await assert.rejects(
    () =>
      client.sendTransaction({
        userId,
        itemId: impWallet.id,
        chainId: 1,
        to: impWallet.address,
        valueWei: "100",
        approved: true,
      }),
    (err) => err.status === 403 && err.code === "WALLET_CHAIN_NOT_ALLOWED"
  )
  await assert.rejects(
    () =>
      client.sendTransaction({
        userId,
        itemId: impWallet.id,
        chainId: 4663,
        to: impWallet.address,
        valueWei: "5000",
        approved: true,
      }),
    (err) => err.status === 403 && err.code === "WALLET_MAX_TX_EXCEEDED"
  )
  step(
    "wallet_policy_and_import",
    "import mode encrypted, chain 403, maxTx 403"
  )

  // 7. HashiCorp Vault Transit live round-trip (if reachable)
  let hvUp = false
  try {
    const hvRes = await fetch(`${hvAddr}/v1/sys/health`, {
      signal: AbortSignal.timeout(2_500),
    })
    hvUp = hvRes.ok
  } catch {
    hvUp = false
  }
  if (!hvUp) {
    skipStep("hashicorp_transit", `${hvAddr} unreachable`)
  } else {
    await fetch(`${hvAddr}/v1/sys/mounts/transit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Vault-Token": hvToken,
      },
      body: JSON.stringify({ type: "transit" }),
    })
    const keyRes = await fetch(
      `${hvAddr}/v1/transit/keys/kompyutah-vault-verify`,
      {
        method: "POST",
        headers: { "X-Vault-Token": hvToken },
      }
    )
    assert.ok(keyRes.ok || keyRes.status === 204 || keyRes.status === 400)
    const transit = createVaultTransitKeyProvider({
      addr: hvAddr,
      token: hvToken,
      keyName: "kompyutah-vault-verify",
    })
    const blob = await encryptVaultSecret({
      userId,
      itemId: "transit-probe",
      kind: "env_secret",
      payload: { kind: "env_secret", value: "transit-round-trip-ok" },
      keyProvider: transit,
    })
    const dec = await decryptVaultSecret({
      userId,
      itemId: "transit-probe",
      kind: "env_secret",
      blob,
      keyProvider: transit,
    })
    assert.equal(dec.value, "transit-round-trip-ok")
    step("hashicorp_transit", "live Transit encrypt/decrypt round-trip ok")
  }

  verdict = "PASS"
} catch (err) {
  failure = err instanceof Error ? err.message : String(err)
  console.error("FAIL:", failure)
} finally {
  await pool
    .query(`DELETE FROM "user" WHERE id = $1`, [userId])
    .catch((error) => {
      const detail = `test user ${userId} and its rows were left behind: ${error.message || error.code}`
      console.error(`CLEANUP FAILED: ${detail}`)
      checks.push({ name: "cleanup", ok: false, detail })
    })
  await pool.end()
  writeFileSync(
    path.join(outDir, "summary.json"),
    JSON.stringify({ verdict, failure, checks }, null, 2) + "\n"
  )
  console.log(`verify-vault artifact: ${path.join(outDir, "summary.json")}`)
}

process.exit(verdict === "PASS" ? 0 : 1)
