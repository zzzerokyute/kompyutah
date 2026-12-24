import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import test from "node:test"

import type { RedeemedLoginLease } from "@kompyutah/vault"

import {
  type LoginFillTimings,
  FILL_LOGIN_SCRIPT,
  fillVaultLogin,
} from "./vault-login-fill"

const LOGIN = {
  purpose: "login",
  userId: "user-1",
  desktopId: "desktop-1",
  itemIds: ["item-1"],
  websites: ["example.com"],
  username: "agent@example.com",
  password: "throwaway-password",
} satisfies RedeemedLoginLease

const PAGE = "https://example.com/signin"

function scenario(
  results: Array<{ stdout?: string; stderr?: string; exitCode?: number }>
) {
  const steps: string[] = []
  const timings: LoginFillTimings[] = []
  const commands: Array<{ command: string; stdin?: string }> = []
  const fill = () =>
    fillVaultLogin({
      run: async (command, { stdin }) => {
        steps.push("run")
        commands.push({ command, ...(stdin ? { stdin } : {}) })
        return { stdout: "", stderr: "", exitCode: 0, ...results.shift() }
      },
      redeem: async () => {
        steps.push("redeem")
        return LOGIN
      },
      submit: false,
      onTimings: (value) => timings.push(value),
    })
  return { steps, timings, commands, fill }
}

test("the browser is ready before the lease is redeemed and typing starts right after", async () => {
  const run = scenario([{ stdout: PAGE }, { stderr: "filled" }])
  assert.deepEqual(await run.fill(), {
    stdout: "example.com",
    stderr: "filled",
    exitCode: 0,
  })
  assert.deepEqual(run.steps, ["run", "redeem", "run"])
  assert.match(run.commands[0].command, /kompyutah-ensure-browser/)
  assert.doesNotMatch(run.commands[1].command, /kompyutah-ensure-browser/)
  assert.equal(run.commands[1].command.includes(LOGIN.password), false)
  assert.match(run.commands[1].stdin ?? "", /throwaway-password/)
  assert.equal(run.timings.length, 1)
  assert.equal(typeof run.timings[0].prepareMs, "number")
  assert.equal(typeof run.timings[0].redeemMs, "number")
  assert.equal(typeof run.timings[0].fillMs, "number")
})

test("a browser that is not ready leaves the lease unredeemed", async () => {
  for (const page of [{ exitCode: 1 }, { stdout: "" }]) {
    const run = scenario([page])
    const reply = await run.fill()
    assert.equal(reply.exitCode, 1)
    assert.match(reply.stderr, /login was not used/)
    assert.deepEqual(run.steps, ["run"])
  }
})

test("another site stops the fill before anything is typed", async () => {
  const run = scenario([{ stdout: "https://evil.test/signin" }])
  const reply = await run.fill()
  assert.equal(reply.exitCode, 1)
  assert.match(reply.stderr, /does not match/)
  assert.deepEqual(run.steps, ["run", "redeem"])
})

test("a username without a password is reported as unfinished", async () => {
  const run = scenario([
    { stdout: PAGE },
    { stderr: "username-only", exitCode: 1 },
  ])
  const reply = await run.fill()
  assert.equal(reply.exitCode, 1)
  assert.match(reply.stderr, /Only the username was typed/)
})

const FAKE_BROWSER = `
const page = JSON.parse(process.env.FAKE_PAGE)
class HTMLInputElement {
  constructor(name) { this.name = name; this.typed = "" }
  get value() { return this.typed }
  set value(text) { this.typed = text }
  focus() {}
  dispatchEvent() {}
}
const fields = Object.fromEntries(page.fields.map((name) => [name, new HTMLInputElement(name)]))
globalThis.HTMLInputElement = HTMLInputElement
globalThis.location = { origin: page.origin }
globalThis.document = {
  querySelector: (selector) =>
    selector.includes('type="password"') ? fields.password ?? null
      : selector.includes('type="email"') ? fields.username ?? null
      : null,
}
globalThis.fetch = async () => ({
  json: async () => [{ type: "page", url: page.listed, webSocketDebuggerUrl: "ws://fake" }],
})
globalThis.WebSocket = class extends EventTarget {
  constructor() { super(); setTimeout(() => this.dispatchEvent(new Event("open"))) }
  send(text) {
    const { id, params } = JSON.parse(text)
    const value = (0, eval)(params.expression)
    const typed = Object.values(fields).filter((f) => f.typed).map((f) => f.name)
    process.stdout.write(JSON.stringify(typed))
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ id, result: { result: { value } } }) }))
  }
  close() {}
}
`

function typeInto(page: { origin: string; fields: string[] }) {
  const ran = spawnSync(
    process.execPath,
    [
      "--import",
      `data:text/javascript,${encodeURIComponent(FAKE_BROWSER)}`,
      "--input-type=module",
      "-e",
      FILL_LOGIN_SCRIPT,
    ],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        FAKE_PAGE: JSON.stringify({ ...page, listed: PAGE }),
      },
      input: JSON.stringify({
        expectedUrl: PAGE,
        username: LOGIN.username,
        password: LOGIN.password,
        submit: false,
      }),
    }
  )
  return { token: ran.stderr, typed: ran.stdout, exitCode: ran.status }
}

test("the page origin is checked again at the moment of typing", () => {
  const fields = ["username", "password"]
  assert.deepEqual(typeInto({ origin: "https://example.com", fields }), {
    token: "filled",
    typed: '["username","password"]',
    exitCode: 0,
  })
  assert.deepEqual(typeInto({ origin: "https://evil.test", fields }), {
    token: "page-mismatch",
    typed: "[]",
    exitCode: 1,
  })
})

test("typing only the username does not count as filled", () => {
  assert.deepEqual(
    typeInto({ origin: "https://example.com", fields: ["username"] }),
    { token: "username-only", typed: '["username"]', exitCode: 1 }
  )
  assert.deepEqual(typeInto({ origin: "https://example.com", fields: [] }), {
    token: "no-field",
    typed: "[]",
    exitCode: 1,
  })
})
