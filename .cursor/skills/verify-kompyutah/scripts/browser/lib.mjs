// Reusable real-browser steps for the Kompyutah stack.
// Chromium comes from Playwright's own build. scripts/browser/setup.sh installs
// playwright-core into run/pw. Nothing here mocks the app or the auth flow.
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const SKILL = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
)
export const REPO = path.resolve(SKILL, "../../..")
export const ORIGIN = (
  process.env.KOMPYUTAH_ORIGIN ?? "http://localhost:3000"
).replace(/\/$/, "")

const requireFromSkill = createRequire(
  path.join(SKILL, "run", "pw", "package.json")
)
const requireFromRepo = createRequire(path.join(REPO, "package.json"))
const requireFromWeb = createRequire(
  path.join(REPO, "apps", "web", "package.json")
)

export function playwright() {
  const fromEnv = process.env.PLAYWRIGHT_CORE
  if (fromEnv) return createRequire(import.meta.url)(fromEnv)
  return requireFromSkill("playwright-core")
}

export function pg() {
  return requireFromRepo("pg")
}

export function viem() {
  return {
    ...requireFromWeb("viem"),
    accounts: requireFromWeb("viem/accounts"),
  }
}

// One folder per run: artifacts/<feature>/<timestamp>/
export function evidenceDir(feature) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const dir = path.join(SKILL, "artifacts", feature, stamp)
  mkdirSync(dir, { recursive: true })
  return dir
}

export function makeLog(dir) {
  const file = path.join(dir, "steps.log")
  return (line) => {
    const stamped = `${new Date().toISOString()} ${line}`
    console.log(stamped)
    appendFileSync(file, `${stamped}\n`)
  }
}

// Real Chromium (new headless, not the headless shell). STACK_HEADED=1 shows the window
// on the machine's display. A short Playwright trace goes next to the screenshots.
export async function openBrowser(dir) {
  const { chromium } = playwright()
  const browser = await chromium.launch({
    channel: "chromium",
    headless: process.env.STACK_HEADED !== "1",
  })
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  })
  await context.tracing.start({ screenshots: true, snapshots: true })
  const page = await context.newPage()
  const consoleLines = []
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      consoleLines.push(`${message.type()}: ${message.text()}`)
    }
  })
  page.on("pageerror", (error) =>
    consoleLines.push(`pageerror: ${error.message}`)
  )
  async function close() {
    writeFileSync(path.join(dir, "console.txt"), consoleLines.join("\n") + "\n")
    await context.tracing
      .stop({ path: path.join(dir, "trace.zip") })
      .catch(() => {})
    await browser.close()
  }
  return { browser, context, page, close }
}

export async function shot(page, dir, name) {
  const file = path.join(dir, `${name}.png`)
  await page.screenshot({ path: file, fullPage: true })
  return file
}

async function capturedMail(email) {
  const token = process.env.MAIL_CAPTURE_TOKEN ?? ""
  if (!token) throw new Error("MAIL_CAPTURE_TOKEN is empty")
  const response = await fetch(
    `${ORIGIN}/api/mail-capture?to=${encodeURIComponent(email)}`,
    {
      headers: { authorization: `Bearer ${token}` },
    }
  )
  if (response.status !== 200)
    throw new Error(`mail capture returned ${response.status}`)
  return (await response.json()).messages
}

// Wait for a message newer than the ones already there. Counting avoids comparing
// clocks across machines.
async function nextCode(email, seen) {
  for (let i = 0; i < 30; i++) {
    const messages = await capturedMail(email)
    const match =
      messages.length > seen ? messages.at(-1).text?.match(/\b(\d{6})\b/) : null
    if (match) return match[1]
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  throw new Error(`no code mailed to ${email}`)
}

// A field filled before React hydrates keeps its DOM value but not its state, so the
// button stays disabled. Fill again until the button reacts.
async function fillUntilEnabled(field, value, button) {
  for (let i = 0; i < 30; i++) {
    await field.fill(value)
    if (await button.isEnabled()) return
    await field.page().waitForTimeout(1000)
  }
  throw new Error("button stayed disabled after filling the field")
}

// Sign up a fresh user through the real sign-in page: email, mailed code, verify.
// The code is read from the app's own mail capture. It is never logged.
export async function signUp(
  page,
  log,
  email = `verify+${Date.now()}@example.invalid`
) {
  await page.goto(`${ORIGIN}/auth/sign-in`)
  const send = page.getByRole("button", { name: "Email me a code" })
  await fillUntilEnabled(page.locator("#email-code"), email, send)
  const seen = (await capturedMail(email)).length
  await send.click()
  await page.getByLabel("Email code").waitFor({ timeout: 30_000 })
  const code = await nextCode(email, seen)
  const verify = page.getByRole("button", { name: "Sign in with code" })
  await fillUntilEnabled(page.getByLabel("Email code"), code, verify)
  await verify.click()
  await page.waitForURL((url) => !url.pathname.startsWith("/auth/"), {
    timeout: 60_000,
  })
  log(`signed up ${email}, landed on ${new URL(page.url()).pathname}`)
  return email
}

export async function userIdFor(email) {
  const client = new (pg().Client)({
    connectionString: process.env.DATABASE_URL,
  })
  await client.connect()
  try {
    const { rows } = await client.query(
      `select id from "user" where email = $1`,
      [email]
    )
    if (!rows[0]) throw new Error(`no user row for ${email}`)
    return rows[0].id
  } finally {
    await client.end()
  }
}

export async function openBilling(page, log) {
  await page.goto(`${ORIGIN}/settings/billing`)
  await page
    .getByRole("heading", { name: "Billing", exact: true })
    .waitFor({ timeout: 60_000 })
  log("billing settings open")
}

// Plan state as the page shows it, from the "Current plan" card and the checkout area.
export async function readPlanState(page) {
  const main = page.locator("main")
  await main
    .getByText("Current plan", { exact: true })
    .waitFor({ timeout: 30_000 })
  const card = page
    .locator("[data-slot=card]", { hasText: "Current plan" })
    .first()
  const text = (await card.innerText()).replace(/\s+/g, " ").trim()
  const body = await main.innerText()
  let plan = "unknown"
  if (/Personal, paid through/.test(text)) plan = "personal"
  else if (/Team, paid through/.test(text)) plan = "team"
  else if (/Free\./.test(text)) plan = "free"
  return {
    plan,
    rail: /\$KOMP/.test(text) ? "komp" : /\bCard\b/.test(text) ? "card" : null,
    billingConfigured: !/Billing is not set up on this server/.test(body),
    checkoutAvailable: !/Checkout is unavailable right now/.test(body),
    kompOffered:
      /Pay with \$KOMP/.test(body) &&
      !/\$KOMP payments are unavailable/.test(body),
    text,
  }
}

export function save(dir, name, value) {
  const file = path.join(dir, name)
  writeFileSync(
    file,
    typeof value === "string" ? value : JSON.stringify(value, null, 2) + "\n"
  )
  return file
}

export function requireEnv(...names) {
  const missing = names.filter((name) => !process.env[name])
  if (missing.length) throw new Error(`missing env: ${missing.join(", ")}`)
}

export function exists(file) {
  return existsSync(file)
}
