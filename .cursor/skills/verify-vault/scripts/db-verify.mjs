import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { createDrizzleVaultRepository } from "../../../../apps/vault/src/store.ts"
import { pool } from "../../../../packages/db/src/index.ts"

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const stamp = new Date().toISOString().replace(/[:.]/g, "-")
const outDir = path.join(SKILL, "artifacts", "db", stamp)
mkdirSync(outDir, { recursive: true })

const RACERS = 32
const DAY_MS = 24 * 60 * 60 * 1000
const userId = `vault-db-${randomUUID()}`
const repo = createDrizzleVaultRepository()
const checks = []

function step(name, detail) {
  console.log(`OK ${name}: ${detail}`)
  checks.push({ name, detail })
}

const race = (run) =>
  Promise.all(Array.from({ length: RACERS }, (_, index) => run(index)))

function newItem(id) {
  return {
    id,
    userId,
    kind: "wallet",
    label: "db-verify",
    hints: null,
    accessPolicy: "auto",
    envName: null,
    metaJson: {},
    blob: {
      secretCiphertext: "x",
      secretIv: "x",
      secretTag: "x",
      wrappedDek: "x",
      kekId: "x",
    },
  }
}

function reserve(itemId, idempotencyKey, valueWei, limit = null) {
  const id = randomUUID()
  return repo
    .reserveSpend(
      {
        id,
        itemId,
        userId,
        chainId: 4663,
        toAddress: "0x000000000000000000000000000000000000dEaD",
        valueWei,
        idempotencyKey,
        requestHash: "hash",
      },
      new Date(Date.now() - DAY_MS),
      (spent) =>
        limit !== null && spent + BigInt(valueWei) > limit
          ? { ok: false, code: "WALLET_DAILY_LIMIT_EXCEEDED", message: "cap" }
          : { ok: true }
    )
    .then((result) => ({ id, ...result }))
}

const count = (results, kind) =>
  results.filter((result) => result.kind === kind).length

let verdict = "FAIL"
let failure = null
let postgres = null

try {
  const server = await pool.query(
    "SELECT current_setting('server_version') AS version, current_setting('TimeZone') AS tz"
  )
  postgres = server.rows[0]
  await pool.query(
    `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
     VALUES ($1, 'Vault DB', $2, false, now(), now())`,
    [userId, `${userId}@example.local`]
  )

  const created = await race(() => repo.createWithCap(newItem(randomUUID()), 3))
  assert.equal(created.filter((result) => result.ok).length, 3)
  step("item_cap", `${RACERS} concurrent creates at cap 3, 3 rows`)

  const wallets = created.flatMap((result) =>
    result.ok ? [result.item.id] : []
  )
  const sameKey = await race(() => reserve(wallets[0], "same-key", "1"))
  assert.equal(count(sameKey, "reserved"), 1)
  assert.equal(count(sameKey, "existing"), RACERS - 1)
  const ledger = await pool.query(
    "SELECT count(*)::int AS n FROM vault_spend_log WHERE item_id = $1",
    [wallets[0]]
  )
  assert.equal(ledger.rows[0].n, 1)
  const otherWallet = await reserve(wallets[1], "same-key", "1")
  assert.equal(otherWallet.kind, "reserved")
  await assert.rejects(
    () =>
      pool.query(
        `INSERT INTO vault_spend_log (id, item_id, user_id, chain_id, to_address, value_wei, idempotency_key)
         VALUES ($1, $2, $3, 1, 'x', '1', 'same-key')`,
        [randomUUID(), wallets[0], userId]
      ),
    { code: "23505" }
  )
  step(
    "idempotency_key",
    `${RACERS} concurrent sends with one key, 1 ledger row; the key is per wallet`
  )

  const capped = await race((index) =>
    reserve(wallets[2], `cap-${index}`, "30", 100n)
  )
  const winners = capped.filter((result) => result.kind === "reserved")
  assert.equal(winners.length, 3)
  step("daily_cap", `${RACERS} concurrent sends of 30 at cap 100, 3 reserved`)

  let inLock = 0
  let overlapping = 0
  await Promise.all(
    Array.from({ length: 8 }, () =>
      repo.withSendLock(wallets[0], async () => {
        inLock += 1
        if (inLock > 1) overlapping += 1
        await new Promise((resolve) => setTimeout(resolve, 25))
        inLock -= 1
      })
    )
  )
  assert.equal(overlapping, 0)
  step(
    "send_lock",
    "8 concurrent withSendLock calls on one wallet never overlap"
  )

  assert.equal(await repo.advanceSpend(winners[0].id, "failed"), true)
  assert.equal(
    (await reserve(wallets[2], "after-failed", "30", 100n)).kind,
    "reserved"
  )
  const settles = await Promise.all([
    repo.advanceSpend(winners[1].id, "failed"),
    repo.advanceSpend(winners[1].id, "signed"),
    repo.advanceSpend(winners[1].id, "broadcasting", "0xabc"),
  ])
  assert.equal(settles.filter(Boolean).length, 1)
  assert.equal(await repo.advanceSpend(winners[2].id, "sent"), false)
  assert.equal(
    await repo.advanceSpend(winners[2].id, "broadcasting", "0xabc"),
    true
  )
  assert.equal(await repo.advanceSpend(winners[2].id, "failed"), false)
  assert.equal(await repo.advanceSpend(winners[2].id, "sent"), true)
  step(
    "ledger_transitions",
    "a failed send frees its budget; a broadcast send cannot become failed"
  )

  const { rows } = await pool.query(
    "SELECT abs(extract(epoch FROM (now() AT TIME ZONE 'UTC') - created_at)) AS drift FROM vault_spend_log WHERE item_id = $1",
    [wallets[0]]
  )
  assert.ok(
    Number(rows[0].drift) < 300,
    `created_at is ${rows[0].drift}s off UTC`
  )
  step("utc_window", `created_at is UTC with database time zone ${postgres.tz}`)

  verdict = "PASS"
} catch (error) {
  failure = error instanceof Error ? error.message : String(error)
  console.error("FAIL:", failure)
} finally {
  await pool
    .query(`DELETE FROM "user" WHERE id = $1`, [userId])
    .catch((error) => {
      verdict = "FAIL"
      failure = `cleanup failed: ${error.message}`
      console.error("FAIL:", failure)
    })
  await pool.end()
  writeFileSync(
    path.join(outDir, "summary.json"),
    `${JSON.stringify({ verdict, failure, postgres, checks }, null, 2)}\n`
  )
  console.log(`db-verify artifact: ${path.join(outDir, "summary.json")}`)
}

process.exit(verdict === "PASS" ? 0 : 1)
