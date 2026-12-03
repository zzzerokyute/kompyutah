import assert from "node:assert/strict"
import test from "node:test"

import type * as AgentTools from "./agent-tools"
import type * as TypeHelpCode from "./type-help-code"

const { shellQuote } = (await import(
  new URL("./agent-tools.ts", import.meta.url).href
)) as typeof AgentTools

const { TYPE_OTP_SCRIPT, buildTypeCodeCommand, interpretTypeResult } =
  (await import(
    new URL("./type-help-code.ts", import.meta.url).href
  )) as typeof TypeHelpCode

const SECRET_CODE = "654321"

test("the type command and script do not contain a verification code", () => {
  const command = buildTypeCodeCommand()
  assert.equal(command.includes(SECRET_CODE), false)
  assert.equal(TYPE_OTP_SCRIPT.includes(SECRET_CODE), false)
  assert.equal(command.includes(shellQuote(TYPE_OTP_SCRIPT)), true)
})

test("only the typed token counts as success", () => {
  assert.equal(interpretTypeResult(0, "typed"), "typed")
  assert.equal(interpretTypeResult(1, "page-mismatch"), "page-mismatch")
  assert.equal(interpretTypeResult(1, "no-field"), "no-field")
  assert.equal(interpretTypeResult(1, `Error: ${SECRET_CODE}`), "failed")
  assert.equal(interpretTypeResult(0, SECRET_CODE), "failed")
})
