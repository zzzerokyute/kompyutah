import assert from "node:assert/strict"
import test from "node:test"

import type * as SessionLimitModule from "./desktop-session-limit"

const { DEV_SESSION_LIMIT_COOKIE, devSessionLimitSeconds } = (await import(
  new URL("./desktop-session-limit.ts", import.meta.url).href
)) as typeof SessionLimitModule

test("next dev reads the session limit cookie", () => {
  assert.equal(
    devSessionLimitSeconds(
      `a=1; ${DEV_SESSION_LIMIT_COOKIE}=120; b=2`,
      "development"
    ),
    120
  )
})

test("a production server ignores the session limit cookie", () => {
  assert.equal(
    devSessionLimitSeconds(`${DEV_SESSION_LIMIT_COOKIE}=120`, "production"),
    null
  )
  assert.equal(
    devSessionLimitSeconds(`${DEV_SESSION_LIMIT_COOKIE}=120`, undefined),
    null
  )
})

test("the session limit cookie takes whole seconds of at least 30", () => {
  assert.equal(
    devSessionLimitSeconds(`${DEV_SESSION_LIMIT_COOKIE}=5`, "development"),
    null
  )
  assert.equal(
    devSessionLimitSeconds(`${DEV_SESSION_LIMIT_COOKIE}=2m`, "development"),
    null
  )
  assert.equal(devSessionLimitSeconds(null, "development"), null)
})
