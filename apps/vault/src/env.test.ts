import assert from "node:assert/strict"
import test from "node:test"

import { loadVaultServiceConfig } from "./env"

test("an empty master key refuses to start and says how to make one", () => {
  for (const NODE_ENV of ["development", "production"] as const) {
    assert.throws(
      () =>
        loadVaultServiceConfig({
          NODE_ENV,
          VAULT_SERVICE_TOKEN: "throwaway-token-with-32-characters",
          VAULT_MASTER_KEY: " ",
        }),
      /VAULT_MASTER_KEY is empty.*openssl rand -base64 32/
    )
  }
})
