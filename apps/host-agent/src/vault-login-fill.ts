import {
  type RedeemedLease,
  matchesLoginWebsites,
  redactSecrets,
} from "@kompyutah/vault"

const ENSURE_BROWSER_CMD = "/usr/local/bin/kompyutah-ensure-browser"

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

export const READ_ACTIVE_URL_SCRIPT = `
try {
  const list = await fetch("http://127.0.0.1:9222/json/list").then((r) => r.json())
  const pages = Array.isArray(list) ? list.filter((p) => p && p.type === "page" && typeof p.url === "string") : []
  process.stdout.write(pages[0]?.url || "")
} catch {
  process.exit(1)
}
`.trim()

export const FILL_LOGIN_SCRIPT = `
const chunks = []
for await (const chunk of process.stdin) chunks.push(chunk)
const input = JSON.parse(Buffer.concat(chunks).toString("utf8"))

function finish(token) {
  process.stderr.write(token)
  process.exit(token === "filled" ? 0 : 1)
}

function canonical(raw) {
  try {
    const u = new URL(raw)
    u.hash = ""
    return u.toString()
  } catch {
    return ""
  }
}

try {
  const list = await fetch("http://127.0.0.1:9222/json/list").then((r) => r.json())
  const expected = canonical(input.expectedUrl)
  const page = (Array.isArray(list) ? list : []).find(
    (p) => p && p.type === "page" && typeof p.url === "string" && canonical(p.url) === expected && typeof p.webSocketDebuggerUrl === "string"
  )
  if (!page) finish("page-mismatch")

  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", () => resolve(), { once: true })
    ws.addEventListener("error", () => reject(new Error("cdp")), { once: true })
  })

  const expression = \`(() => {
    if (location.origin !== \${JSON.stringify(new URL(input.expectedUrl).origin)}) return "page-mismatch";
    const data = \${JSON.stringify({ username: input.username, password: input.password, submit: Boolean(input.submit) })};
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    const fill = (el, val) => {
      if (!el || val == null) return false;
      el.focus();
      if (setter) setter.call(el, val); else el.value = val;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    };
    const pass = document.querySelector('input[type="password"]:not([disabled])');
    const userSelectors = [
      'input[autocomplete="username"]',
      'input[type="email"]',
      'input[name*="user" i]',
      'input[name*="email" i]',
      'input[id*="user" i]',
      'input[id*="email" i]',
      'input[type="text"]'
    ];
    let user = null;
    if (pass && pass.form) {
      user = userSelectors.map((s) => pass.form.querySelector(s)).find(Boolean) || null;
    }
    if (!user) {
      user = userSelectors.map((s) => document.querySelector(s)).find(Boolean) || null;
    }
    const typedUser = Boolean(data.username) && fill(user, data.username);
    if (!fill(pass, data.password)) return typedUser ? "username-only" : "no-field";
    if (data.submit) {
      const form = pass.form || user?.form;
      if (form && typeof form.requestSubmit === "function") form.requestSubmit();
      else if (form) form.submit();
    }
    return "filled";
  })()\`

  const status = await new Promise((resolve, reject) => {
    ws.addEventListener("message", (event) => {
      let msg
      try { msg = JSON.parse(String(event.data)) } catch { return }
      if (msg.id !== 1) return
      if (msg.error) reject(new Error("cdp"))
      else resolve(msg.result?.result?.value)
    })
    ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression, returnByValue: true } }))
  })
  ws.close()
  finish(["filled", "username-only", "page-mismatch", "no-field"].includes(status) ? status : "failed")
} catch {
  finish("failed")
}
`.trim()

export function buildReadActiveUrlCommand(): string {
  return `${ENSURE_BROWSER_CMD} && node --input-type=module -e ${shellQuote(READ_ACTIVE_URL_SCRIPT)}`
}

export function buildFillLoginCommand(): string {
  return `node --input-type=module -e ${shellQuote(FILL_LOGIN_SCRIPT)}`
}

const PREPARE_TIMEOUT_MS = 10_000
const FILL_TIMEOUT_MS = 20_000

const FILL_FAILURES: Record<string, string> = {
  "page-mismatch":
    "The page changed before the login was typed. Nothing was typed.",
  "no-field":
    "No username or password field was found on the page. Nothing was typed.",
  "username-only":
    "Only the username was typed. The page has no password field. Continue to the password step, then fill the login again.",
}

const FILL_UNKNOWN =
  "The login fill did not finish. Check the page before you try again."

type CommandResult = { stdout: string; stderr: string; exitCode: number }

export type LoginFillTimings = {
  prepareMs: number
  redeemMs: number | null
  fillMs: number | null
}

export async function fillVaultLogin(input: {
  run(
    command: string,
    options: { timeoutMs: number; stdin?: string }
  ): Promise<CommandResult>
  redeem(): Promise<RedeemedLease>
  submit: boolean
  onTimings(timings: LoginFillTimings): void
}): Promise<CommandResult> {
  const timings: LoginFillTimings = {
    prepareMs: 0,
    redeemMs: null,
    fillMs: null,
  }
  let mark = performance.now()
  const lap = () => {
    const since = mark
    mark = performance.now()
    return Math.round(mark - since)
  }
  const refuse = (stderr: string) => ({ stdout: "", stderr, exitCode: 1 })

  try {
    const page = await input.run(buildReadActiveUrlCommand(), {
      timeoutMs: PREPARE_TIMEOUT_MS,
    })
    timings.prepareMs = lap()
    const activeUrl = page.stdout.trim()
    if (page.exitCode !== 0 || !activeUrl) {
      return refuse(
        "Could not read the active browser page. The login was not used."
      )
    }

    const login = await input.redeem()
    timings.redeemMs = lap()
    if (login.purpose !== "login") {
      throw new Error("Vault lease purpose mismatch for login fill")
    }
    const match = matchesLoginWebsites(activeUrl, login.websites)
    if (!match.ok) return refuse(match.reason)

    const filled = await input.run(buildFillLoginCommand(), {
      timeoutMs: FILL_TIMEOUT_MS,
      stdin: JSON.stringify({
        expectedUrl: activeUrl,
        username: login.username,
        password: login.password,
        submit: input.submit,
      }),
    })
    timings.fillMs = lap()
    const redactions = [{ name: "PASSWORD", value: login.password }]
    if (filled.exitCode === 0) {
      return {
        stdout: redactSecrets(match.host, redactions),
        stderr: "filled",
        exitCode: 0,
      }
    }
    const token = filled.stderr.trim().split(/\s+/).at(-1) ?? ""
    return refuse(FILL_FAILURES[token] ?? FILL_UNKNOWN)
  } finally {
    input.onTimings(timings)
  }
}
