import assert from "node:assert/strict"
import { createHmac, randomBytes, randomUUID } from "node:crypto"
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import pg from "pg"

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const stamp = new Date().toISOString().replace(/[:.]/g, "-")
const outDir = path.join(SKILL, "artifacts", "vault", stamp)
mkdirSync(outDir, { recursive: true })
const logFile = path.join(outDir, "steps.log")
const checks = []

function step(name, detail = "") {
  const line = `${new Date().toISOString()} OK ${name}${detail ? ` — ${detail}` : ""}`
  console.log(line)
  appendFileSync(logFile, `${line}\n`)
  checks.push({ name, ok: true, detail })
}

const origin = (
  process.env.KOMPYUTAH_ORIGIN || "http://127.0.0.1:3000"
).replace(/\/+$/, "")
const dbUrl = process.env.DATABASE_URL || ""
const authSecret = process.env.BETTER_AUTH_SECRET || ""

assert.ok(dbUrl, "DATABASE_URL is required")
assert.ok(authSecret, "BETTER_AUTH_SECRET is required")

function signSessionCookie(token, secret) {
  const sig = createHmac("sha256", secret).update(token).digest("base64")
  return `${encodeURIComponent(`${token}.${sig}`)}`
}

const pool = new pg.Pool({ connectionString: dbUrl })
const userId = `web-vault-e2e-${randomUUID()}`
const sessionId = randomUUID()
const sessionToken = randomBytes(24).toString("base64url")
const desktopId = randomUUID()
const helpId = randomUUID()

let verdict = "FAIL"
let failure = null

try {
  // 1. Signed-out gates
  const pageGate = await fetch(`${origin}/settings/vault`, {
    redirect: "manual",
  })
  assert.ok(pageGate.status === 307 || pageGate.status === 302)
  assert.ok(
    (pageGate.headers.get("location") || "").includes(
      "/auth/sign-in?redirectTo=%2Fsettings%2Fvault"
    )
  )
  const apiGate = await fetch(`${origin}/api/vault`)
  assert.equal(apiGate.status, 401)
  step("signed_out_gates", `/settings/vault=${pageGate.status}, /api/vault=401`)

  // 2. Real synthetic user + Better Auth session row
  await pool.query(
    `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at) VALUES ($1, $2, $3, true, now(), now())`,
    [userId, "Web Vault E2E", `${userId}@example.local`]
  )
  await pool.query(
    `INSERT INTO "session" (id, expires_at, token, created_at, updated_at, user_id) VALUES ($1, now() + interval '1 hour', $2, now(), now(), $3)`,
    [sessionId, sessionToken, userId]
  )
  const cookie = `better-auth.session_token=${signSessionCookie(sessionToken, authSecret)}`

  // 3. Signed-in /settings/vault HTML check
  const pageRes = await fetch(`${origin}/settings/vault`, {
    headers: { cookie },
    redirect: "manual",
  })
  assert.equal(
    pageRes.status,
    200,
    `expected 200 on /settings/vault, got ${pageRes.status}`
  )
  const html = await pageRes.text()
  assert.ok(html.toLowerCase().includes("kompyutah"))
  step("settings_vault_ssr", "200 HTML with signed-in session cookie")

  // 4. Full /api/vault CRUD + Free cap 3 + write-only guarantee
  const secretVal = `sk-web-e2e-${randomUUID()}`
  const loginPw = `pw-web-e2e-${randomUUID()}`
  const postJson = async (body) =>
    fetch(`${origin}/api/vault`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(body),
    })

  const r1 = await postJson({
    kind: "env_secret",
    envName: "WEB_E2E_KEY",
    value: secretVal,
    accessPolicy: "auto",
  })
  assert.equal(r1.status, 201)
  const j1 = await r1.json()
  assert.equal(JSON.stringify(j1).includes(secretVal), false)

  const r2 = await postJson({
    kind: "login",
    websites: ["https://example.com/login"],
    username: "e2e@example.com",
    password: loginPw,
    accessPolicy: "auto",
  })
  assert.equal(r2.status, 201)
  const j2 = await r2.json()
  assert.equal(JSON.stringify(j2).includes(loginPw), false)

  const r3 = await postJson({
    kind: "wallet",
    mode: "generate",
    label: "Web E2E Wallet",
    allowedChains: [4663],
    accessPolicy: "approve",
  })
  assert.equal(r3.status, 201)
  const j3 = await r3.json()
  assert.equal(j3.item.kind, "wallet")
  assert.equal("privateKey" in j3.item, false)

  const r4 = await postJson({
    kind: "env_secret",
    envName: "OVER_CAP",
    value: "nope",
    accessPolicy: "auto",
  })
  assert.equal(r4.status, 403)

  const listRes = await fetch(`${origin}/api/vault`, { headers: { cookie } })
  assert.equal(listRes.status, 200)
  const listJson = await listRes.json()
  assert.equal(listJson.counts.all, 3)
  assert.equal(listJson.maxVaultItems, 3)
  assert.equal(JSON.stringify(listJson).includes(secretVal), false)
  assert.equal(JSON.stringify(listJson).includes(loginPw), false)

  const patchRes = await fetch(`${origin}/api/vault/${j1.item.id}`, {
    method: "PATCH",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ label: "Updated E2E Key" }),
  })
  assert.equal(patchRes.status, 200)
  const delRes = await fetch(`${origin}/api/vault/${j1.item.id}`, {
    method: "DELETE",
    headers: { cookie },
  })
  assert.equal(delRes.status, 200)
  step("api_vault_crud_and_cap", "POST/GET/PATCH/DELETE + Free cap 3 verified")

  // 5. vault_approval resolve via /api/desktop/help/resolve
  await pool.query(
    `INSERT INTO desktop (id, user_id, template_id, status, created_at, updated_at) VALUES ($1, $2, 'base', 'stopped', now(), now())`,
    [desktopId, userId]
  )
  await pool.query(
    `INSERT INTO human_help_request (id, desktop_id, user_id, kind, reason, approval, page_url, tab_key, status, created_at, updated_at) VALUES ($1, $2, $3, 'vault_approval', 'Sign test message', $4::jsonb, '', 'vault:test-scope', 'pending', now(), now())`,
    [
      helpId,
      desktopId,
      userId,
      JSON.stringify({
        title: "Sign test message",
        claim: null,
        fields: [{ label: "Message", text: "hi", hiddenBytes: 0 }],
        details: [],
        hiddenFields: 0,
      }),
    ]
  )
  const resolveRes = await fetch(`${origin}/api/desktop/help/resolve`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ requestId: helpId, outcome: "done" }),
  })
  assert.equal(
    resolveRes.status,
    200,
    `help resolve returned ${resolveRes.status}`
  )
  const helpRow = await pool.query(
    `SELECT status FROM human_help_request WHERE id = $1`,
    [helpId]
  )
  assert.equal(helpRow.rows[0]?.status, "resolved")
  const auditRow = await pool.query(
    `SELECT tool FROM desktop_audit_log WHERE desktop_id = $1 AND tool = 'human.help.resolved'`,
    [desktopId]
  )
  assert.equal(auditRow.rows.length, 1)
  step(
    "vault_approval_resolve",
    "resolved via /api/desktop/help/resolve + audit logged"
  )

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
  console.log(`vault-e2e artifact: ${path.join(outDir, "summary.json")}`)
}

process.exit(verdict === "PASS" ? 0 : 1)
