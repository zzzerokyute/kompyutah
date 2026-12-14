/**
 * Throwaway proof for email OTP, magic link, and MCP OAuth.
 *
 * Rerun from the repo root while the web app is up with
 * KOMPYUTAH_PROTO_EMAIL_AUTH=1 and a local Postgres:
 *
 *   node prototypes/email-auth/prove.mjs
 *
 * Env:
 *   KOMPYUTAH_PROTO_ORIGIN   default http://127.0.0.1:3000
 *   KOMPYUTAH_PROTO_MAILBOX  default /tmp/kompyutah-proto-mailbox.jsonl
 *   KOMPYUTAH_PROTO_EVIDENCE default prototypes/email-auth/evidence
 *   DATABASE_URL             used only to expire an OTP row
 */
import { createHash, randomBytes } from "node:crypto"
import { spawn } from "node:child_process"
import { createServer } from "node:http"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const ORIGIN = process.env.KOMPYUTAH_PROTO_ORIGIN ?? "http://127.0.0.1:3000"
const MAILBOX =
  process.env.KOMPYUTAH_PROTO_MAILBOX ?? "/tmp/kompyutah-proto-mailbox.jsonl"
const EVIDENCE = resolve(
  process.env.KOMPYUTAH_PROTO_EVIDENCE ?? resolve(HERE, "evidence")
)
const DATABASE_URL =
  process.env.DATABASE_URL ??
  "postgres://kompyutah:kompyutah@127.0.0.1:5432/kompyutah"

const results = []

function redact(value) {
  return String(value)
    .replace(/code\s+\d{4,8}/gi, "code [redacted]")
    .replace(
      /([?&](?:token|code|sig|access_token|refresh_token)=)[^&\s"]+/gi,
      "$1[redacted]"
    )
    .replace(
      /"(token|access_token|refresh_token|id_token|otp|code|sessionToken)"\s*:\s*"[^"]+"/gi,
      '"$1":"[redacted]"'
    )
    .replace(
      /better-auth\.session_token=[^;\s]+/gi,
      "better-auth.session_token=[redacted]"
    )
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
}

class Jar {
  constructor() {
    this.map = new Map()
  }
  absorb(response) {
    const list =
      typeof response.headers.getSetCookie === "function"
        ? response.headers.getSetCookie()
        : []
    for (const line of list) {
      const pair = line.split(";")[0]
      const eq = pair.indexOf("=")
      if (eq <= 0) continue
      this.map.set(pair.slice(0, eq), pair.slice(eq + 1))
    }
  }
  header() {
    return [...this.map.entries()].map(([k, v]) => `${k}=${v}`).join("; ")
  }
  names() {
    return [...this.map.keys()]
  }
}

async function http(transcript, label, url, options = {}) {
  const jar = options.jar
  const headers = new Headers(options.headers ?? {})
  if (jar && jar.header()) headers.set("cookie", jar.header())
  if (!headers.has("origin")) headers.set("origin", ORIGIN)
  const init = {
    method: options.method ?? "GET",
    headers,
    redirect: "manual",
    body: options.body,
  }
  const response = await fetch(url, init)
  if (jar) jar.absorb(response)
  const text = await response.text()
  const setCookie = response.headers.get("set-cookie")
  transcript.push({
    label,
    method: init.method,
    url: redact(url),
    status: response.status,
    location: redact(response.headers.get("location") ?? ""),
    setCookieNames: setCookie ? "present" : "",
    cookieNames: jar ? jar.names() : [],
    body: redact(text).slice(0, 1500),
  })
  return { response, text, location: response.headers.get("location") }
}

async function readMail(email) {
  const raw = await readFile(MAILBOX, "utf8").catch(() => "")
  const lines = raw.trim().split("\n").filter(Boolean)
  for (let i = lines.length - 1; i >= 0; i--) {
    const row = JSON.parse(lines[i])
    if (row.to === email) return row
  }
  return null
}

async function waitMail(email) {
  for (let i = 0; i < 20; i++) {
    const row = await readMail(email)
    if (row) return row
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error(`no mail for ${email}`)
}

function otpFrom(mail) {
  const match = /code\s+(\d{4,8})/.exec(mail.text)
  if (!match) throw new Error("otp missing from mailbox")
  return match[1]
}

async function sendOtp(transcript, email) {
  return http(
    transcript,
    "send-otp",
    `${ORIGIN}/api/auth/email-otp/send-verification-otp`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, type: "sign-in" }),
    }
  )
}

async function signOtp(transcript, jar, email, otp, extra = {}) {
  return http(
    transcript,
    "sign-in-otp",
    `${ORIGIN}/api/auth/sign-in/email-otp`,
    {
      method: "POST",
      jar,
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({ email, otp, ...extra }),
    }
  )
}

async function session(transcript, jar) {
  return http(transcript, "get-session", `${ORIGIN}/api/auth/get-session`, {
    jar,
  })
}

function redirectTarget(status, location, text) {
  if (location) return location
  if (status < 200 || status >= 300) return ""
  try {
    const body = JSON.parse(text)
    if (typeof body.url === "string") return body.url
    if (typeof body.redirectURL === "string") return body.redirectURL
  } catch {
    return ""
  }
  return ""
}

function stamp(email) {
  return email.replace("@", `+${Date.now()}@`)
}

async function caseA() {
  const transcript = []
  const email = stamp("proto-a@example.com")
  const jar = new Jar()
  const sent = await sendOtp(transcript, email)
  const mail = await waitMail(email)
  const otp = otpFrom(mail)
  const signed = await signOtp(transcript, jar, email, otp, { name: "Proto A" })
  const sess = await session(transcript, jar)
  const ok =
    sent.response.status === 200 &&
    signed.response.status === 200 &&
    sess.text.includes(email.toLowerCase())
  return {
    id: "A",
    ok,
    note: "OTP sign-up over HTTP then get-session",
    transcript,
  }
}

async function caseB() {
  const transcript = []
  const email = stamp("proto-b@example.com")
  const jar1 = new Jar()
  await sendOtp(transcript, email)
  const first = otpFrom(await waitMail(email))
  await signOtp(transcript, jar1, email, first, { name: "Proto B" })
  const jar2 = new Jar()
  await sendOtp(transcript, email)
  const second = otpFrom(await waitMail(email))
  const signed = await signOtp(transcript, jar2, email, second)
  const sess = await session(transcript, jar2)
  const ok =
    signed.response.status === 200 && sess.text.includes(email.toLowerCase())
  return {
    id: "B",
    ok,
    note: "OTP sign-in for an existing email user",
    transcript,
  }
}

async function magicLink(transcript, email, callbackURL) {
  const body = { email, name: "Proto Link", callbackURL }
  await http(
    transcript,
    "send-magic",
    `${ORIGIN}/api/auth/sign-in/magic-link`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }
  )
  const mail = await waitMail(email)
  if (!mail.text.startsWith("http")) throw new Error("magic link url missing")
  return mail.text.trim()
}

async function caseC() {
  const transcript = []
  const email = stamp("proto-c@example.com")
  const jar = new Jar()
  const url = await magicLink(transcript, email, `${ORIGIN}/`)
  let next = url
  let status = 0
  for (let hop = 0; hop < 6 && next; hop++) {
    const hopRes = await http(transcript, `magic-http-${hop}`, next, {
      jar,
      headers: { accept: "text/html" },
    })
    status = hopRes.response.status
    next =
      hopRes.location && hopRes.location.startsWith("http")
        ? hopRes.location
        : ""
    if (status < 300 || status >= 400) break
  }
  const sess = await session(transcript, jar)
  const httpOk = sess.text.includes(email.toLowerCase())

  const browserEmail = stamp("proto-c-browser@example.com")
  const browserUrl = await magicLink(transcript, browserEmail, `${ORIGIN}/`)
  const browser = await headless(browserUrl)
  transcript.push({
    label: "magic-headless",
    finalUrl: redact(browser.finalUrl),
    cookieNames: browser.cookie,
    documentCookieEmpty: browser.documentCookie === "",
    error: browser.error ?? "",
  })
  const browserOk = browser.cookie.includes("session_token")
  return {
    id: "C",
    ok: httpOk && browserOk,
    note: `HTTP session ${httpOk}; headless cookie ${browserOk}`,
    transcript,
  }
}

async function headless(url) {
  const port = 9300 + Math.floor(Math.random() * 200)
  const dataDir = `/tmp/kompyutah-proto-chrome-${port}`
  const proc = spawn(
    "google-chrome",
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      `--user-data-dir=${dataDir}`,
      `--remote-debugging-port=${port}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  )
  try {
    let version
    for (let i = 0; i < 40; i++) {
      try {
        version = await (
          await fetch(`http://127.0.0.1:${port}/json/version`)
        ).json()
        break
      } catch {
        await new Promise((r) => setTimeout(r, 100))
      }
    }
    if (!version)
      return {
        finalUrl: "",
        cookie: "",
        error: "chrome debugger did not start",
      }
    const ws = new WebSocket(version.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve)
      ws.addEventListener("error", reject)
    })
    let id = 0
    const pending = new Map()
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data)
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg)
        pending.delete(msg.id)
      }
    })
    const send = (method, params = {}) =>
      new Promise((resolve) => {
        const next = ++id
        pending.set(next, resolve)
        ws.send(JSON.stringify({ id: next, method, params }))
      })
    const created = await send("Target.createTarget", { url: "about:blank" })
    const target = created.result.targetId
    const attached = await send("Target.attachToTarget", {
      targetId: target,
      flatten: true,
    })
    const sessionId = attached.result.sessionId
    const page = (method, params = {}) =>
      new Promise((resolve) => {
        const next = ++id
        pending.set(next, resolve)
        ws.send(JSON.stringify({ id: next, sessionId, method, params }))
      })
    await page("Page.enable")
    await page("Network.enable")
    await page("Page.navigate", { url })
    await new Promise((r) => setTimeout(r, 1500))
    const loc = await page("Runtime.evaluate", {
      expression: "location.href",
      returnByValue: true,
    })
    const visible = await page("Runtime.evaluate", {
      expression: "document.cookie",
      returnByValue: true,
    })
    const cookies = await page("Network.getCookies", { urls: [ORIGIN] })
    const names = (cookies.result?.cookies ?? []).map((cookie) => cookie.name)
    ws.close()
    return {
      finalUrl: loc.result?.result?.value ?? "",
      cookie: names.join(" "),
      documentCookie: visible.result?.result?.value ?? "",
    }
  } catch (error) {
    return {
      finalUrl: "",
      cookie: "",
      error: error instanceof Error ? error.message : String(error),
    }
  } finally {
    proc.kill("SIGKILL")
  }
}

function pkce() {
  const verifier = randomBytes(32).toString("base64url")
  const challenge = createHash("sha256").update(verifier).digest("base64url")
  return { verifier, challenge }
}

function listenRedirect() {
  return new Promise((resolve) => {
    const hits = []
    const server = createServer((req, res) => {
      hits.push(req.url ?? "")
      res.writeHead(200, { "content-type": "text/plain" })
      res.end("ok")
    })
    server.listen(0, "127.0.0.1", () => {
      const address = server.address()
      const port = typeof address === "object" && address ? address.port : 0
      resolve({
        redirectUri: `http://127.0.0.1:${port}/callback`,
        hits,
        close: () => server.close(),
      })
    })
  })
}

async function mcpFlow(kind) {
  const transcript = []
  const email = stamp(`proto-d-${kind}@example.com`)
  const listener = await listenRedirect()
  const jar = new Jar()
  try {
    const discovery = await http(
      transcript,
      "discovery",
      `${ORIGIN}/api/auth/.well-known/oauth-authorization-server`
    )
    const meta = JSON.parse(discovery.text)
    const registerUrl = meta.registration_endpoint
    const authorizeUrl = meta.authorization_endpoint
    const tokenUrl = meta.token_endpoint
    const registered = await http(transcript, "dcr", registerUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: `proto-${kind}`,
        redirect_uris: [listener.redirectUri],
        grant_types: ["authorization_code"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        application_type: "native",
      }),
    })
    const client = JSON.parse(registered.text)
    const { verifier, challenge } = pkce()
    const state = randomBytes(8).toString("hex")
    const params = new URLSearchParams({
      response_type: "code",
      client_id: client.client_id,
      redirect_uri: listener.redirectUri,
      code_challenge: challenge,
      code_challenge_method: "S256",
      scope: "openid profile email desktop:read",
      state,
      resource: `${ORIGIN}/mcp`,
    })
    const authorize = await http(
      transcript,
      "authorize-logged-out",
      `${authorizeUrl}?${params}`,
      { jar, headers: { accept: "application/json" } }
    )
    const loginTarget = redirectTarget(
      authorize.response.status,
      authorize.location,
      authorize.text
    )
    const login = new URL(loginTarget, ORIGIN)
    const signedQuery = login.search.replace(/^\?/, "")
    transcript.push({
      label: "oauth-login-redirect",
      path: login.pathname,
      hasSig: login.searchParams.has("sig"),
      hasClientId: login.searchParams.has("client_id"),
    })

    if (kind === "otp") {
      await sendOtp(transcript, email)
      const otp = otpFrom(await waitMail(email))
      const signed = await signOtp(transcript, jar, email, otp, {
        name: "Proto D",
        oauth_query: signedQuery,
      })
      const continued = redirectTarget(
        signed.response.status,
        signed.location,
        signed.text
      )
      transcript.push({
        label: "otp-oauth-continuation",
        signInStatus: signed.response.status,
        location: redact(continued),
        keptSig: signedQuery.includes("sig="),
      })
      await finishConsent(transcript, jar, continued, signedQuery, listener)
    } else {
      const continuation = `${authorizeUrl}?${params}`
      const link = await magicLink(transcript, email, continuation)
      let next = link
      for (let hop = 0; hop < 8 && next; hop++) {
        const hopRes = await http(transcript, `magic-oauth-${hop}`, next, {
          jar,
          headers: { accept: "application/json" },
        })
        if (listener.hits.length > 0) break
        const target = redirectTarget(
          hopRes.response.status,
          hopRes.location,
          hopRes.text
        )
        if (!target) break
        const landed = new URL(target, ORIGIN)
        if (landed.pathname.includes("consent")) {
          await finishConsent(
            transcript,
            jar,
            target,
            landed.search.replace(/^\?/, ""),
            listener
          )
          break
        }
        next = landed.toString()
      }
    }

    const codeUrl = listener.hits[0] ?? ""
    const code = new URL(codeUrl, listener.redirectUri).searchParams.get("code")
    transcript.push({
      label: "redirect-hit",
      gotCode: Boolean(code),
      stateMatch:
        new URL(
          codeUrl || listener.redirectUri,
          listener.redirectUri
        ).searchParams.get("state") === state,
    })
    if (!code) {
      return {
        id: `D-${kind}`,
        ok: false,
        note: "no authorization code",
        transcript,
      }
    }
    const token = await http(transcript, "token", tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: listener.redirectUri,
        client_id: client.client_id,
        code_verifier: verifier,
        resource: `${ORIGIN}/mcp`,
      }),
    })
    const access = JSON.parse(token.text).access_token
    const call = await http(transcript, "mcp-tool", `${ORIGIN}/mcp`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${access}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "desktop_status", arguments: {} },
      }),
    })
    const ok =
      token.response.status === 200 &&
      call.response.status !== 401 &&
      !call.text.includes("invalid_token")
    return {
      id: `D-${kind}`,
      ok,
      note: `token ${token.response.status}; mcp ${call.response.status}`,
      transcript,
    }
  } catch (error) {
    transcript.push({
      label: "error",
      body: error instanceof Error ? error.message : String(error),
    })
    return { id: `D-${kind}`, ok: false, note: "threw", transcript }
  } finally {
    listener.close()
  }
}

async function finishConsent(transcript, jar, location, signedQuery, listener) {
  const consentQuery = location
    ? new URL(location, ORIGIN).search.replace(/^\?/, "")
    : signedQuery
  const consent = await http(
    transcript,
    "consent",
    `${ORIGIN}/api/auth/oauth2/consent`,
    {
      method: "POST",
      jar,
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({ accept: true, oauth_query: consentQuery }),
    }
  )
  let next = consent.location
  if (!next) {
    try {
      const body = JSON.parse(consent.text)
      next = body.url || body.redirectURL || ""
    } catch {
      next = ""
    }
  }
  for (let hop = 0; hop < 6 && next && listener.hits.length === 0; hop++) {
    const hopRes = await http(transcript, `consent-follow-${hop}`, next, {
      jar,
      headers: { accept: "text/html" },
    })
    next = hopRes.location ?? ""
    if (hopRes.response.status < 300 || hopRes.response.status >= 400) break
  }
}

async function caseE() {
  const transcript = []
  const email = stamp("proto-e@example.com")
  await sendOtp(transcript, email)
  const otp = otpFrom(await waitMail(email))
  const wrong = await signOtp(
    transcript,
    new Jar(),
    email,
    otp === "000000" ? "111111" : "000000"
  )
  const expiredEmail = stamp("proto-e-expired@example.com")
  await sendOtp(transcript, expiredEmail)
  await waitMail(expiredEmail)
  await expireOtp(expiredEmail.toLowerCase())
  const expired = await signOtp(
    transcript,
    new Jar(),
    expiredEmail,
    otpFrom(await waitMail(expiredEmail))
  )
  const reuseEmail = stamp("proto-e-reuse@example.com")
  const link = await magicLink(transcript, reuseEmail, `${ORIGIN}/`)
  const first = await http(transcript, "magic-once", link, {
    jar: new Jar(),
    headers: { accept: "text/html" },
  })
  const second = await http(transcript, "magic-twice", link, {
    jar: new Jar(),
    headers: { accept: "text/html" },
  })
  const signup = await http(
    transcript,
    "password-signup",
    `${ORIGIN}/api/auth/sign-up/email`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: stamp("proto-e-signup@example.com"),
        password: "correct-horse-battery",
        name: "Nope",
      }),
    }
  )
  const wrongOk = wrong.response.status >= 400
  const expiredOk = expired.response.status >= 400
  const reuseOk =
    second.response.status >= 400 ||
    (second.location ?? "").includes("error") ||
    second.text.includes("INVALID_TOKEN") ||
    second.text.includes("error")
  const signupOk = signup.response.status >= 400
  return {
    id: "E",
    ok: wrongOk && expiredOk && reuseOk && signupOk,
    note: `wrong ${wrong.response.status}; expired ${expired.response.status}; reuse ${second.response.status} ${redact(second.location ?? "")}; signup ${signup.response.status}`,
    transcript,
  }
}

function expireOtp(email) {
  const identifier = `sign-in-otp-${email}`
  return new Promise((resolvePromise, reject) => {
    const sql = `UPDATE verification SET expires_at = now() - interval '2 minutes' WHERE identifier = '${identifier.replaceAll("'", "''")}'`
    const proc = spawn(
      "psql",
      [DATABASE_URL, "-v", "ON_ERROR_STOP=1", "-c", sql],
      {
        stdio: ["ignore", "pipe", "pipe"],
      }
    )
    let err = ""
    proc.stderr.on("data", (chunk) => {
      err += chunk
    })
    proc.on("exit", (code) => {
      if (code === 0) resolvePromise()
      else reject(new Error(err || `psql ${code}`))
    })
  })
}

async function main() {
  await mkdir(EVIDENCE, { recursive: true })
  const cases = [
    caseA,
    caseB,
    caseC,
    () => mcpFlow("otp"),
    () => mcpFlow("magic"),
    caseE,
  ]
  for (const run of cases) {
    try {
      results.push(await run())
    } catch (error) {
      results.push({
        id: "threw",
        ok: false,
        note: error instanceof Error ? error.message : String(error),
        transcript: [],
      })
    }
  }
  const summary = results.map(({ id, ok, note }) => ({
    id,
    pass: ok ? "PASS" : "FAIL",
    note,
  }))
  await writeFile(
    resolve(EVIDENCE, "summary.json"),
    JSON.stringify(summary, null, 2)
  )
  for (const row of results) {
    await writeFile(
      resolve(EVIDENCE, `${row.id}.json`),
      JSON.stringify(
        { ok: row.ok, note: row.note, transcript: row.transcript },
        null,
        2
      )
    )
  }
  console.log(JSON.stringify(summary, null, 2))
  if (results.some((row) => !row.ok)) process.exitCode = 1
}

await main()
