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
    let filledAny = false;
    if (data.username && user) filledAny = fill(user, data.username) || filledAny;
    if (data.password && pass) filledAny = fill(pass, data.password) || filledAny;
    if (!filledAny) return "no-field";
    if (data.submit) {
      const form = pass?.form || user?.form;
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
  finish(status === "filled" ? "filled" : "no-field")
} catch {
  finish("failed")
}
`.trim()

export function buildReadActiveUrlCommand(): string {
  return `${ENSURE_BROWSER_CMD} && node --input-type=module -e ${shellQuote(READ_ACTIVE_URL_SCRIPT)}`
}

export function buildFillLoginCommand(): string {
  return `${ENSURE_BROWSER_CMD} && node --input-type=module -e ${shellQuote(FILL_LOGIN_SCRIPT)}`
}
