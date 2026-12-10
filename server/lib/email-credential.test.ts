import assert from "node:assert/strict"
import test from "node:test"

import type * as EmailCredentialModule from "./email-credential"

const { isDisabledEmailCredentialRequest } = (await import(
  new URL("./email-credential.ts", import.meta.url).href
)) as typeof EmailCredentialModule

test("email sign-in and sign-up are not reachable, and X sign-in still is", () => {
  assert.equal(
    isDisabledEmailCredentialRequest(
      "https://kompyutah.com/api/auth/sign-in/email"
    ),
    true
  )
  assert.equal(
    isDisabledEmailCredentialRequest(
      "https://kompyutah.com/api/auth/sign-up/email"
    ),
    true
  )
  assert.equal(
    isDisabledEmailCredentialRequest(
      "https://kompyutah.com/api/auth/reset-password/token"
    ),
    true
  )
  assert.equal(
    isDisabledEmailCredentialRequest(
      "https://kompyutah.com/api/auth/sign-in/social"
    ),
    false
  )
  assert.equal(
    isDisabledEmailCredentialRequest(
      "https://kompyutah.com/api/auth/callback/twitter"
    ),
    false
  )
})
