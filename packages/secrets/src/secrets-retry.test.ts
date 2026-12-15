import assert from "node:assert/strict"
import test from "node:test"

import {
  SECRETS_RETRY_BUDGET_MS,
  SECRETS_RETRY_CAP_MS,
  isTransientSecretsError,
  secretsRetryBudgetMs,
  secretsRetryWaitMs,
} from "./secrets-retry"

test("dns, connection, and timeout failures are retried", () => {
  for (const code of ["EAI_AGAIN", "ENOTFOUND", "ECONNREFUSED", "ETIMEDOUT"]) {
    const cause = Object.assign(new Error("lookup"), { code })
    const error = new TypeError("fetch failed", { cause })
    assert.equal(isTransientSecretsError(error), true, code)
  }
  assert.equal(
    isTransientSecretsError(
      Object.assign(new Error("timeout"), { name: "TimeoutError" })
    ),
    true
  )
  assert.equal(
    isTransientSecretsError(
      Object.assign(new Error("aborted"), { name: "AbortError" })
    ),
    true
  )
})

test("server 5xx is retried and auth or other 4xx is not", () => {
  assert.equal(
    isTransientSecretsError(Object.assign(new Error("up"), { status: 503 })),
    true
  )
  assert.equal(
    isTransientSecretsError(Object.assign(new Error("up"), { status: 500 })),
    true
  )
  assert.equal(
    isTransientSecretsError(Object.assign(new Error("no"), { status: 401 })),
    false
  )
  assert.equal(
    isTransientSecretsError(Object.assign(new Error("no"), { status: 403 })),
    false
  )
  assert.equal(
    isTransientSecretsError(Object.assign(new Error("no"), { status: 404 })),
    false
  )
  assert.equal(
    isTransientSecretsError(new Error("VAULT_TOKEN is missing")),
    false
  )
  assert.equal(
    isTransientSecretsError(new Error("Vault secret is empty")),
    false
  )
})

test("retry waits grow and stay inside the cap", () => {
  const first = secretsRetryWaitMs(1, 0)
  const second = secretsRetryWaitMs(2, 0)
  const later = secretsRetryWaitMs(20, 1)
  assert.equal(first, 250)
  assert.ok(second > first)
  assert.ok(later <= SECRETS_RETRY_CAP_MS)
  assert.ok(secretsRetryWaitMs(3, 0) < secretsRetryWaitMs(3, 1))
})

test("the retry budget stays bounded", () => {
  assert.equal(secretsRetryBudgetMs({}), SECRETS_RETRY_BUDGET_MS)
  assert.equal(secretsRetryBudgetMs({ SECRETS_RETRY_BUDGET_MS: "1500" }), 1500)
  assert.equal(
    secretsRetryBudgetMs({ SECRETS_RETRY_BUDGET_MS: "999999999" }),
    SECRETS_RETRY_BUDGET_MS
  )
  assert.equal(
    secretsRetryBudgetMs({ SECRETS_RETRY_BUDGET_MS: "nope" }),
    SECRETS_RETRY_BUDGET_MS
  )
})
