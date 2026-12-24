import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import test from "node:test"

import type * as Db from "@kompyutah/db"
import type * as Schema from "@kompyutah/db/schema"
import type * as HelpDb from "./human-help-db"

const url = process.env.HELP_TEST_DATABASE_URL

const APPROVAL = {
  title: "Run a command with Vault secrets",
  claim: null,
  fields: [{ label: "Command", text: "deploy --prod", hiddenBytes: 0 }],
  details: [],
  hiddenFields: 0,
}
const MINUTE = 60_000

test(
  "a vault approval is spent once, by its owner, for its digest, in time",
  {
    skip: !url,
  },
  async (t) => {
    process.env.DATABASE_URL = url
    process.env.NATS_URL = "nats://127.0.0.1:1"
    const { db, pool } = (await import("@kompyutah/db")) as typeof Db
    const { user } = (await import("@kompyutah/db/schema")) as typeof Schema
    const {
      consumeVaultApproval,
      listHelpRequests,
      loadHelpContext,
      saveHelpRequest,
      settleHelpRow,
    } = (await import(
      new URL("./human-help-db.ts", import.meta.url).href
    )) as typeof HelpDb
    t.after(() => pool.end())

    const userId = randomUUID()
    const stranger = randomUUID()
    await db
      .insert(user)
      .values(
        [userId, stranger].map((id) => ({ id, name: "t", email: `${id}@test` }))
      )

    const ask = async (approval: typeof APPROVAL | null) => {
      const digest = `vault:${randomUUID()}`
      const { request, desktopId } = await saveHelpRequest({
        userId,
        kind: "vault_approval",
        reason: APPROVAL.title,
        approval,
        pageUrl: "",
        tabKey: digest,
      })
      const settle = (status: "resolved" | "declined") =>
        settleHelpRow({ id: request.id, desktopId, status, note: null })
      const use = (
        overrides: Partial<Parameters<typeof consumeVaultApproval>[0]> = {}
      ) =>
        consumeVaultApproval({
          userId,
          approvalRequestId: request.id,
          digest,
          ...overrides,
        })
      return { id: request.id, settle, use }
    }

    const granted = await ask(APPROVAL)
    const stored = await loadHelpContext(userId, granted.id)
    assert.deepEqual(stored.request?.approval, APPROVAL)
    assert.equal(await granted.use(), false, "still pending")
    assert.equal((await granted.settle("resolved"))?.status, "resolved")
    assert.equal(await granted.use({ digest: "vault:other" }), false)
    assert.equal(await granted.use({ userId: stranger }), false)
    const race = await Promise.all([
      granted.use(),
      granted.use(),
      granted.use(),
    ])
    assert.deepEqual(race.filter(Boolean), [true])
    assert.equal(await granted.use(), false, "already used")

    const stale = await ask(APPROVAL)
    await stale.settle("resolved")
    const later = (minutes: number) => new Date(Date.now() + minutes * MINUTE)
    assert.equal(await stale.use({ now: later(11) }), false, "expired")
    assert.equal(await stale.use({ now: later(9) }), true)

    const blank = await ask(null)
    assert.equal(await blank.settle("resolved"), null)
    assert.equal(await blank.use(), false)
    assert.equal((await blank.settle("declined"))?.status, "declined")

    const digest = `vault:${randomUUID()}`
    const asks = await Promise.all(
      Array.from({ length: 7 }, () =>
        saveHelpRequest({
          userId,
          kind: "vault_approval",
          reason: APPROVAL.title,
          approval: APPROVAL,
          pageUrl: "",
          tabKey: digest,
        })
      )
    )
    assert.equal(asks.filter((item) => item.created).length, 1)
    const pending = await listHelpRequests(asks[0]!.desktopId, "pending")
    assert.equal(pending.filter((row) => row.tabKey === digest).length, 1)
    assert.equal(new Set(asks.map((item) => item.request.id)).size, 1)
  }
)
