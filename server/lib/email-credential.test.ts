import assert from "node:assert/strict"
import test from "node:test"

import type * as EmailCredentialModule from "./email-credential"

const { isDisabledEmailCredentialRequest } = (await import(
  new URL("./email-credential.ts", import.meta.url).href
)) as typeof EmailCredentialModule

test("existing users can sign in with email, and new email sign-up is blocked", () => {
  assert.equal(
    isDisabledEmailCredentialRequest(
      "https://kompyutah.com/api/auth/sign-in/email"
    ),
    false
  )
  assert.equal(
    isDisabledEmailCredentialRequest(
      "https://kompyutah.com/api/auth/sign-up/email"
    ),
    true
  )
  assert.equal(
    isDisabledEmailCredentialRequest(
      "https://kompyutah.com/api/auth/request-password-reset"
    ),
    true
  )
  assert.equal(
    isDisabledEmailCredentialRequest(
      "https://kompyutah.com/api/auth/send-verification-email"
    ),
    true
  )
  assert.equal(
    isDisabledEmailCredentialRequest(
      "https://kompyutah.com/api/auth/verify-email"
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
