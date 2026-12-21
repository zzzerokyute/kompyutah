import assert from "node:assert/strict"
import test from "node:test"

import { REDACTED, redactRecord, redactString, redactValue } from "./redact"

test("redacts sensitive keys recursively", () => {
  const redacted = redactRecord({
    authorization: "Bearer abc",
    nested: {
      cookie: "sid=1",
      "set-cookie": "sid=1",
      token: "t",
      secret: "s",
      password: "p",
      passwd: "p",
      privateKey: "k",
      private_key: "k",
      apiKey: "k",
      api_key: "k",
      access_token: "k",
      refresh_token: "k",
      email: "user@example.com",
      user_email: "user@example.com",
      phone: "555",
      address: "1 Main",
      desktopId: "desk_1",
    },
  })
  assert.equal(redacted.authorization, REDACTED)
  const nested = redacted.nested as Record<string, unknown>
  for (const key of [
    "cookie",
    "set-cookie",
    "token",
    "secret",
    "password",
    "passwd",
    "privateKey",
    "private_key",
    "apiKey",
    "api_key",
    "access_token",
    "refresh_token",
    "email",
    "user_email",
    "phone",
    "address",
  ]) {
    assert.equal(nested[key], REDACTED, key)
  }
  assert.equal(nested.desktopId, "desk_1")
})

test("redacts bearer tokens and emails inside strings", () => {
  assert.equal(
    redactString("Authorization Bearer super-secret and mail me@example.com"),
    `Authorization ${REDACTED} and mail ${REDACTED}`
  )
})

test("serializes Error instances and survives circular references", () => {
  const error = new Error("failed for user@example.com")
  const circular: Record<string, unknown> = { error }
  circular.self = circular
  const redacted = redactValue(circular) as Record<string, unknown>
  const serialized = redacted.error as Record<string, unknown>
  assert.equal(serialized.name, "Error")
  assert.equal(serialized.message, `failed for ${REDACTED}`)
  assert.equal(typeof serialized.stack, "string")
  assert.equal(redacted.self, "[Circular]")
})
