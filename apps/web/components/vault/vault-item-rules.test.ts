import assert from "node:assert/strict"
import test from "node:test"

import type * as Rules from "./vault-item-rules"

const {
  deleteConfirmation,
  deleteVaultItem,
  isDeleteConfirmed,
  labelOrDefault,
  parseChainId,
} = (await import(
  new URL("./vault-item-rules.ts", import.meta.url).href
)) as typeof Rules

const wallet = {
  kind: "wallet",
  label: "Agent burner",
  address: "0x1111111111111111111111111111111111111111",
} as const

test("a wallet is only deleted after its label is typed", () => {
  const { title, warning, subject } = deleteConfirmation(wallet)
  assert.match(title, /Agent burner/)
  assert.equal(subject, wallet.address)
  assert.match(warning, /cannot be recovered/)

  for (const typed of ["", "agent burner", "Agent", "delete"]) {
    assert.equal(isDeleteConfirmed(wallet, typed), false, typed)
  }
  assert.equal(isDeleteConfirmed(wallet, "Agent burner"), true)
})

test("logins and env secrets need the dialog but no typing", () => {
  const login = {
    kind: "login",
    label: "Work",
    websites: ["example.com"],
  } as const
  const secret = {
    kind: "env_secret",
    label: "Key",
    envName: "API_KEY",
  } as const
  assert.equal(
    isDeleteConfirmed({ ...login, websites: [...login.websites] }, ""),
    true
  )
  assert.equal(isDeleteConfirmed(secret, ""), true)
  assert.equal(deleteConfirmation(secret).subject, "API_KEY")
})

test("a failed delete always gives a message", async () => {
  const offline = await deleteVaultItem("i1", async () => {
    throw new TypeError("fetch failed")
  })
  assert.match(offline.ok ? "" : offline.message, /may not have been deleted/)

  const html = await deleteVaultItem(
    "i1",
    async () => new Response("<html>", { status: 502 })
  )
  assert.deepEqual(html, { ok: false, message: "Could not delete item." })

  const known = await deleteVaultItem("i1", async () =>
    Response.json({ message: "Item not found" }, { status: 404 })
  )
  assert.deepEqual(known, { ok: false, message: "Item not found" })

  const done = await deleteVaultItem("i1", async () => Response.json({}))
  assert.deepEqual(done, { ok: true })
})

test("an emptied label goes back to the default name", () => {
  assert.equal(labelOrDefault("  ", "API_KEY"), "API_KEY")
  assert.equal(labelOrDefault(" Mine ", "API_KEY"), "Mine")
})

test("only positive whole chain ids are accepted", () => {
  assert.equal(parseChainId(" 137 "), 137)
  for (const bad of [
    "",
    "0",
    "-1",
    "1.5",
    "0x89",
    "1e3",
    "base",
    "9".repeat(20),
  ]) {
    assert.equal(parseChainId(bad), null, bad)
  }
})
