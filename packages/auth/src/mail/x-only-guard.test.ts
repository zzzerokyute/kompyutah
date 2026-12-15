import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import test from "node:test"

import { APIError } from "better-auth/api"

import {
  emailFromMagicLinkValue,
  isXOnlyUnverified,
  magicLinkLookupIdentifier,
  rejectXOnlyUnverifiedProof,
} from "./x-only-guard"

test("isXOnlyUnverified is only an unverified user whose accounts are all X", () => {
  assert.equal(
    isXOnlyUnverified({ emailVerified: false }, [{ providerId: "twitter" }]),
    true
  )
  assert.equal(
    isXOnlyUnverified({ emailVerified: true }, [{ providerId: "twitter" }]),
    false
  )
  assert.equal(isXOnlyUnverified(null, [{ providerId: "twitter" }]), false)
  assert.equal(isXOnlyUnverified({ emailVerified: false }, []), false)
  assert.equal(
    isXOnlyUnverified({ emailVerified: false }, [
      { providerId: "twitter" },
      { providerId: "credential" },
    ]),
    false
  )
})

test("magic link lookup hashes the token the same way Better Auth stores it", () => {
  const token = "sample-token"
  const hashed = createHash("sha256").update(token).digest("base64url")
  assert.equal(magicLinkLookupIdentifier(token), `magic-link:${hashed}`)
  assert.equal(
    emailFromMagicLinkValue(
      JSON.stringify({ type: "magic-link", email: "a@example.invalid" })
    ),
    "a@example.invalid"
  )
  assert.equal(emailFromMagicLinkValue("not-json"), null)
})

test("rejectXOnlyUnverifiedProof fails closed and does not touch a verified X user", async () => {
  const calls: string[] = []
  const adapter = {
    async findUserByEmail(email: string) {
      calls.push(email)
      if (email === "x-only@example.invalid") {
        return {
          user: { emailVerified: false },
          accounts: [{ providerId: "twitter" }],
        }
      }
      if (email === "verified@example.invalid") {
        return {
          user: { emailVerified: true },
          accounts: [{ providerId: "twitter" }],
        }
      }
      return null
    },
    async findVerificationValue() {
      return {
        value: JSON.stringify({
          type: "magic-link",
          email: "x-only@example.invalid",
        }),
      }
    },
  }
  await assert.rejects(
    () =>
      rejectXOnlyUnverifiedProof(
        "/sign-in/email-otp",
        { email: "x-only@example.invalid" },
        null,
        adapter
      ),
    (error: unknown) =>
      error instanceof APIError &&
      error.status === "BAD_REQUEST" &&
      error.message === "Invalid email or code"
  )
  await rejectXOnlyUnverifiedProof(
    "/sign-in/email-otp",
    { email: "verified@example.invalid" },
    null,
    adapter
  )
  await rejectXOnlyUnverifiedProof(
    "/sign-in/email-otp",
    { email: "new@example.invalid" },
    null,
    adapter
  )
  await assert.rejects(
    () =>
      rejectXOnlyUnverifiedProof(
        "/magic-link/verify",
        null,
        { token: "sample-token" },
        adapter
      ),
    (error: unknown) => error instanceof APIError
  )
  assert.deepEqual(calls, [
    "x-only@example.invalid",
    "verified@example.invalid",
    "new@example.invalid",
    "x-only@example.invalid",
  ])
})
