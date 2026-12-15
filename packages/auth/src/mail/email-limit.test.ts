import assert from "node:assert/strict"
import test from "node:test"

import { APIError } from "better-auth/api"

import { consumeEmailSendLimit, nextEmailBucket } from "./email-limit"

test("an email bucket allows three OTP sends in a minute and blocks the fourth", () => {
  const windowMs = 60_000
  let row = nextEmailBucket(null, 1_000, windowMs, 3)
  assert.equal(row.allowed, true)
  row = nextEmailBucket(row, 2_000, windowMs, 3)
  row = nextEmailBucket(row, 3_000, windowMs, 3)
  const blocked = nextEmailBucket(row, 4_000, windowMs, 3)
  assert.equal(blocked.allowed, false)
  const later = nextEmailBucket(blocked, 4_000 + windowMs, windowMs, 3)
  assert.equal(later.allowed, true)
  assert.equal(later.count, 1)
})

test("consumeEmailSendLimit stores the bucket and rejects the next send", async () => {
  const rows = new Map<string, { count: number; lastRequest: number }>()
  const adapter = {
    async findMany<T>(args: {
      where: Array<{ field: string; value: string }>
    }): Promise<T[]> {
      const key = args.where[0]?.value ?? ""
      const row = rows.get(key)
      return (row ? [row] : []) as T[]
    },
    async create(args: { data: Record<string, unknown> }) {
      rows.set(String(args.data.key), {
        count: Number(args.data.count),
        lastRequest: Number(args.data.lastRequest),
      })
    },
    async update(args: {
      where: Array<{ field: string; value: string }>
      update: Record<string, unknown>
    }) {
      const key = args.where[0]?.value ?? ""
      rows.set(key, {
        count: Number(args.update.count),
        lastRequest: Number(args.update.lastRequest),
      })
    },
  }
  await consumeEmailSendLimit(adapter, "magic", "A@Example.invalid", 10)
  await consumeEmailSendLimit(adapter, "magic", "a@example.invalid", 20)
  await consumeEmailSendLimit(adapter, "magic", "a@example.invalid", 30)
  await consumeEmailSendLimit(adapter, "magic", "a@example.invalid", 40)
  await consumeEmailSendLimit(adapter, "magic", "a@example.invalid", 50)
  await assert.rejects(
    () => consumeEmailSendLimit(adapter, "magic", "a@example.invalid", 60),
    (error: unknown) =>
      error instanceof APIError && error.status === "TOO_MANY_REQUESTS"
  )
  assert.equal(rows.size, 1)
})
