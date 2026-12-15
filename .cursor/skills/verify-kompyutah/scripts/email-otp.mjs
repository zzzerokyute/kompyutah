/**
 * Email OTP, magic link, and MCP OAuth driver.
 *
 * The app must be up with MAIL_CAPTURE=on, MAIL_CAPTURE_TOKEN, and
 * KOMPYUTAH_AUTH_RATE_LIMIT=on (production already rate-limits).
 *
 *   MAIL_CAPTURE_TOKEN=... node .cursor/skills/verify-kompyutah/scripts/email-otp.mjs
 *
 * KOMPYUTAH_ORIGIN defaults to loopback port 3000.
 * DATABASE_URL is required. The driver uses it to expire an OTP and to exhaust attempts.
 */
import { createHash, randomBytes } from "node:crypto"
import { createServer } from "node:http"
import { mkdir, writeFile } from "node:fs/promises"
import pg from "pg"

const ORIGIN = process.env.KOMPYUTAH_ORIGIN ?? "http://127.0.0.1:3000"
const TOKEN = process.env.MAIL_CAPTURE_TOKEN ?? ""
const DATABASE_URL = process.env.DATABASE_URL ?? ""
const EVIDENCE = process.env.KOMPYUTAH_EMAIL_OTP_EVIDENCE ?? ""

const results = []
const paceLog = { otpSend: [], otpSign: [], magicSend: [] }

function redact(value) {
  return String(value)
    .replace(/code\s+\d{4,8}/gi, "code [redacted]")
    .replace(
      /([?&](?:token|code|sig|access_token|refresh_token)=)[^&\s"]+/gi,
      "$1[redacted]"
    )
    .replace(
      /"(token|access_token|refresh_token|id_token|otp|code)"\s*:\s*"[^"]+"/gi,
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
    return [...this.map.entries()]
      .map(([key, value]) => `${key}=${value}`)
      .join("; ")
  }
}

async function http(transcript, label, url, options = {}) {
  const jar = options.jar
  const headers = new Headers(options.headers ?? {})
  if (jar && jar.header()) headers.set("cookie", jar.header())
  if (!headers.has("origin")) headers.set("origin", ORIGIN)
  const response = await fetch(url, {
    method: options.method ?? "GET",
    headers,
    redirect: "manual",
    body: options.body,
  })
  if (jar) jar.absorb(response)
  const text = await response.text()
  transcript.push({
    label,
    method: options.method ?? "GET",
    url: redact(url),
    status: response.status,
    location: redact(response.headers.get("location") ?? ""),
    body: redact(text).slice(0, 800),
  })
  return { response, text, location: response.headers.get("location") }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function pace(kind, max) {
  const windowMs = 60_000
  const now = Date.now()
  paceLog[kind] = paceLog[kind].filter((at) => now - at < windowMs)
  if (paceLog[kind].length >= max) {
    const wait = windowMs - (now - paceLog[kind][0]) + 100
    await sleep(wait)
    paceLog[kind] = []
  }
  paceLog[kind].push(Date.now())
}

async function waitMail(email) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const response = await fetch(
      `${ORIGIN}/api/mail-capture?to=${encodeURIComponent(email)}`,
      { headers: { authorization: `Bearer ${TOKEN}` } }
    )
    if (response.status === 200) {
      const body = await response.json()
      const last = body.messages?.at(-1)
      if (last) return last
    }
    await sleep(150)
  }
  throw new Error(`no mail for ${email}`)
}

function otpFrom(mail) {
  const match = /code\s+(\d{4,8})/.exec(mail.text)
  if (!match) throw new Error("otp missing from mailbox")
  return match[1]
}

function emailAddress(label) {
  return `${label}-${Date.now()}-${randomBytes(3).toString("hex")}@example.invalid`
}

async function sendOtp(transcript, email, paced = true) {
  if (paced) await pace("otpSend", 2)
  const send = () =>
    http(
      transcript,
      "send-otp",
      `${ORIGIN}/api/auth/email-otp/send-verification-otp`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, type: "sign-in" }),
      }
    )
  let sent = await send()
  if (paced && sent.response.status === 429) {
    await sleep(61_000)
    paceLog.otpSend = []
    sent = await send()
  }
  if (paced && sent.response.status !== 200) {
    throw new Error(`otp send ${sent.response.status}`)
  }
  return sent
}

async function signOtp(transcript, jar, email, otp, extra = {}) {
  await pace("otpSign", 3)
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
      body: JSON.stringify({ email, otp, name: extra.name, ...extra }),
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

async function withDb(fn) {
  const client = new pg.Client({ connectionString: DATABASE_URL })
  await client.connect()
  try {
    return await fn(client)
  } finally {
    await client.end()
  }
}

function record(row) {
  results.push(row)
}

async function caseSignup() {
  const transcript = []
  const email = emailAddress("otp-signup")
  const jar = new Jar()
  const sent = await sendOtp(transcript, email)
  const otp = otpFrom(await waitMail(email))
  const signed = await signOtp(transcript, jar, email, otp, {
    name: "Otp Signup",
  })
  const sess = await session(transcript, jar)
  const ok =
    sent.response.status === 200 &&
    signed.response.status === 200 &&
    sess.text.includes(email)
  record({
    id: "otp-signup",
    ok,
    note: `send ${sent.response.status} sign ${signed.response.status}`,
    transcript,
  })
}

async function caseSignin() {
  const transcript = []
  const email = emailAddress("otp-signin")
  await sendOtp(transcript, email)
  await signOtp(transcript, new Jar(), email, otpFrom(await waitMail(email)), {
    name: "Otp Signin",
  })
  await sendOtp(transcript, email)
  const jar = new Jar()
  const signed = await signOtp(
    transcript,
    jar,
    email,
    otpFrom(await waitMail(email))
  )
  const sess = await session(transcript, jar)
  record({
    id: "otp-signin",
    ok: signed.response.status === 200 && sess.text.includes(email),
    note: `sign ${signed.response.status}`,
    transcript,
  })
}

async function openMagic(transcript, email, callbackURL) {
  await pace("magicSend", 3)
  await http(
    transcript,
    "send-magic",
    `${ORIGIN}/api/auth/sign-in/magic-link`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, name: "Link User", callbackURL }),
    }
  )
  const mail = await waitMail(email)
  const link = mail.text.trim()
  if (!link.startsWith("http")) throw new Error("magic link url missing")
  return link
}

async function confirmMagic(transcript, jar, link) {
  const page = await http(transcript, "magic-get", link, {
    jar,
    headers: { accept: "text/html" },
  })
  const showed = page.response.status === 200 && page.text.includes("Continue")
  const before = await session(transcript, jar)
  const untouched = !before.text.includes("@example.invalid")
  const parsed = new URL(link)
  const body = new URLSearchParams({
    token: parsed.searchParams.get("token") ?? "",
    callbackURL: parsed.searchParams.get("callbackURL") ?? `${ORIGIN}/`,
  })
  const posted = await http(
    transcript,
    "magic-post",
    `${ORIGIN}/auth/magic-link/confirm`,
    {
      method: "POST",
      jar,
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "text/html",
      },
      body,
    }
  )
  let next = redirectTarget(
    posted.response.status,
    posted.location,
    posted.text
  )
  for (let hop = 0; hop < 6 && next; hop++) {
    const hopRes = await http(transcript, `magic-follow-${hop}`, next, {
      jar,
      headers: { accept: "text/html" },
    })
    if (hopRes.response.status < 300 || hopRes.response.status >= 400) break
    next = hopRes.location ?? ""
  }
  const again = await http(
    transcript,
    "magic-post-again",
    `${ORIGIN}/auth/magic-link/confirm`,
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    }
  )
  return { showed, untouched, posted, again }
}

async function caseMagic() {
  const transcript = []
  const email = emailAddress("magic")
  const jar = new Jar()
  const link = await openMagic(transcript, email, `${ORIGIN}/`)
  const confirmed = await confirmMagic(transcript, jar, link)
  const sess = await session(transcript, jar)
  const ok =
    confirmed.showed &&
    confirmed.untouched &&
    sess.text.includes(email) &&
    confirmed.again.response.status >= 400
  record({
    id: "magic-confirm",
    ok,
    note: `get ${confirmed.showed} post-again ${confirmed.again.response.status}`,
    transcript,
  })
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
  let next = redirectTarget(
    consent.response.status,
    consent.location,
    consent.text
  )
  for (let hop = 0; hop < 6 && next && listener.hits.length === 0; hop++) {
    const hopRes = await http(transcript, `consent-follow-${hop}`, next, {
      jar,
      headers: { accept: "text/html" },
    })
    next = hopRes.location ?? ""
    if (hopRes.response.status < 300 || hopRes.response.status >= 400) break
  }
}

async function mcpFlow(kind) {
  const transcript = []
  const email = emailAddress(`mcp-${kind}`)
  const listener = await listenRedirect()
  const jar = new Jar()
  try {
    const discovery = await http(
      transcript,
      "discovery",
      `${ORIGIN}/api/auth/.well-known/oauth-authorization-server`
    )
    const meta = JSON.parse(discovery.text)
    const registered = await http(
      transcript,
      "dcr",
      meta.registration_endpoint,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          client_name: `email-${kind}`,
          redirect_uris: [listener.redirectUri],
          grant_types: ["authorization_code"],
          response_types: ["code"],
          token_endpoint_auth_method: "none",
          application_type: "native",
        }),
      }
    )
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
      "authorize",
      `${meta.authorization_endpoint}?${params}`,
      {
        jar,
        headers: { accept: "application/json" },
      }
    )
    const loginTarget = redirectTarget(
      authorize.response.status,
      authorize.location,
      authorize.text
    )
    const login = new URL(loginTarget, ORIGIN)
    const signedQuery = login.search.replace(/^\?/, "")

    if (kind === "otp") {
      await sendOtp(transcript, email)
      const signed = await signOtp(
        transcript,
        jar,
        email,
        otpFrom(await waitMail(email)),
        {
          name: "Mcp Otp",
          oauth_query: signedQuery,
        }
      )
      await finishConsent(
        transcript,
        jar,
        redirectTarget(signed.response.status, signed.location, signed.text),
        signedQuery,
        listener
      )
    } else {
      const link = await openMagic(
        transcript,
        email,
        `${meta.authorization_endpoint}?${params}`
      )
      const page = await http(transcript, "magic-get", link, {
        headers: { accept: "text/html" },
      })
      const parsed = new URL(link)
      const posted = await http(
        transcript,
        "magic-post",
        `${ORIGIN}/auth/magic-link/confirm`,
        {
          method: "POST",
          jar,
          headers: {
            "content-type": "application/x-www-form-urlencoded",
            accept: "application/json",
          },
          body: new URLSearchParams({
            token: parsed.searchParams.get("token") ?? "",
            callbackURL: parsed.searchParams.get("callbackURL") ?? "",
          }),
        }
      )
      let next = redirectTarget(
        posted.response.status,
        posted.location,
        posted.text
      )
      if (page.response.status !== 200) next = ""
      for (let hop = 0; hop < 8 && next && listener.hits.length === 0; hop++) {
        const landed = new URL(next, ORIGIN)
        if (landed.pathname.includes("consent")) {
          await finishConsent(
            transcript,
            jar,
            next,
            landed.search.replace(/^\?/, ""),
            listener
          )
          break
        }
        const hopRes = await http(transcript, `magic-oauth-${hop}`, next, {
          jar,
          headers: { accept: "application/json" },
        })
        next = redirectTarget(
          hopRes.response.status,
          hopRes.location,
          hopRes.text
        )
      }
    }

    const codeUrl = listener.hits[0] ?? ""
    const code = new URL(
      codeUrl || listener.redirectUri,
      listener.redirectUri
    ).searchParams.get("code")
    if (!code) {
      record({
        id: `mcp-${kind}`,
        ok: false,
        note: "no authorization code",
        transcript,
      })
      return
    }
    const token = await http(transcript, "token", meta.token_endpoint, {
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
    await http(transcript, "mcp-init", `${ORIGIN}/mcp`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${access}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "email-otp", version: "0" },
        },
      }),
    })
    const call = await http(transcript, "mcp-tool", `${ORIGIN}/mcp`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${access}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "desktop_status", arguments: {} },
      }),
    })
    const ok =
      token.response.status === 200 &&
      call.response.status !== 401 &&
      !call.text.includes("invalid_token") &&
      (call.text.includes("desktop") || call.text.includes("runtimeConfigured"))
    record({
      id: `mcp-${kind}`,
      ok,
      note: `token ${token.response.status} mcp ${call.response.status}`,
      transcript,
    })
  } catch (error) {
    record({
      id: `mcp-${kind}`,
      ok: false,
      note: error instanceof Error ? error.message : String(error),
      transcript,
    })
  } finally {
    listener.close()
  }
}

async function caseNegative() {
  const transcript = []
  const wrongEmail = emailAddress("wrong")
  await sendOtp(transcript, wrongEmail)
  const otp = otpFrom(await waitMail(wrongEmail))
  const wrong = await signOtp(
    transcript,
    new Jar(),
    wrongEmail,
    otp === "000000" ? "111111" : "000000"
  )

  const expiredEmail = emailAddress("expired")
  await sendOtp(transcript, expiredEmail)
  await waitMail(expiredEmail)
  await withDb((client) =>
    client.query(
      `UPDATE verification SET expires_at = now() - interval '2 minutes' WHERE identifier = $1`,
      [`sign-in-otp-${expiredEmail}`]
    )
  )
  const expired = await signOtp(
    transcript,
    new Jar(),
    expiredEmail,
    otpFrom(await waitMail(expiredEmail))
  )

  const attemptsEmail = emailAddress("attempts")
  await sendOtp(transcript, attemptsEmail)
  const attemptsOtp = otpFrom(await waitMail(attemptsEmail))
  await withDb((client) =>
    client.query(
      `UPDATE verification SET value = regexp_replace(value, ':[0-9]+$', ':3') WHERE identifier = $1`,
      [`sign-in-otp-${attemptsEmail}`]
    )
  )
  const attempts = await signOtp(
    transcript,
    new Jar(),
    attemptsEmail,
    attemptsOtp
  )

  const reuseEmail = emailAddress("reuse")
  const link = await openMagic(transcript, reuseEmail, `${ORIGIN}/`)
  await confirmMagic(transcript, new Jar(), link)

  const signup = await http(
    transcript,
    "password-signup",
    `${ORIGIN}/api/auth/sign-up/email`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: emailAddress("password"),
        password: "correct-horse-battery",
        name: "Nope",
      }),
    }
  )
  const social = await http(
    transcript,
    "x-sign-in",
    `${ORIGIN}/api/auth/sign-in/social`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        provider: "twitter",
        callbackURL: `${ORIGIN}/desktop`,
      }),
    }
  )
  const xOpen =
    social.response.status !== 404 &&
    social.response.status < 500 &&
    (social.text.includes("oauth2/authorize") ||
      (social.location ?? "").includes("oauth"))

  record({
    id: "wrong-otp",
    ok: wrong.response.status >= 400,
    note: `status ${wrong.response.status}`,
    transcript,
  })
  record({
    id: "expired-otp",
    ok: expired.response.status >= 400,
    note: `status ${expired.response.status}`,
    transcript: [],
  })
  record({
    id: "attempts-exhausted",
    ok: attempts.response.status >= 400,
    note: `status ${attempts.response.status}`,
    transcript: [],
  })
  record({
    id: "password-signup-closed",
    ok: signup.response.status >= 400,
    note: `status ${signup.response.status}`,
    transcript: [],
  })
  record({
    id: "x-sign-in-open",
    ok: xOpen,
    note: `status ${social.response.status}`,
    transcript: [],
  })
}

async function seedXUser(email, verified) {
  const userId = randomBytes(12).toString("hex")
  const accountRowId = randomBytes(12).toString("hex")
  const sessionId = randomBytes(12).toString("hex")
  await withDb(async (client) => {
    await client.query(
      `INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
       VALUES ($1, 'X User', $2, $3, now(), now())`,
      [userId, email, verified]
    )
    await client.query(
      `INSERT INTO account (id, account_id, provider_id, user_id, created_at, updated_at)
       VALUES ($1, $2, 'twitter', $3, now(), now())`,
      [accountRowId, `tw-${accountRowId}`, userId]
    )
    await client.query(
      `INSERT INTO session (id, expires_at, token, created_at, updated_at, user_id)
       VALUES ($1, now() + interval '1 day', $2, now(), now(), $3)`,
      [sessionId, randomBytes(16).toString("hex"), userId]
    )
  })
  return userId
}

async function xRows(email) {
  return withDb(async (client) => {
    const users = await client.query(
      `SELECT id, email_verified FROM "user" WHERE email = $1 ORDER BY id`,
      [email]
    )
    const ids = users.rows.map((row) => row.id)
    const accounts = await client.query(
      `SELECT id, provider_id, user_id FROM account WHERE user_id = ANY($1::text[]) ORDER BY id`,
      [ids]
    )
    const sessions = await client.query(
      `SELECT id, user_id FROM session WHERE user_id = ANY($1::text[]) ORDER BY id`,
      [ids]
    )
    return {
      users: users.rows,
      accounts: accounts.rows,
      sessions: sessions.rows,
    }
  })
}

async function caseXOnly() {
  const transcript = []
  const blockedEmail = emailAddress("x-only")
  const userId = await seedXUser(blockedEmail, false)
  const before = await xRows(blockedEmail)
  await sendOtp(transcript, blockedEmail)
  const otp = otpFrom(await waitMail(blockedEmail))
  const otpTry = await signOtp(transcript, new Jar(), blockedEmail, otp)
  const link = await openMagic(transcript, blockedEmail, `${ORIGIN}/`)
  const parsed = new URL(link)
  const posted = await http(
    transcript,
    "x-only-magic-post",
    `${ORIGIN}/auth/magic-link/confirm`,
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        token: parsed.searchParams.get("token") ?? "",
        callbackURL: parsed.searchParams.get("callbackURL") ?? `${ORIGIN}/`,
      }),
    }
  )
  const after = await xRows(blockedEmail)
  const blockedOk =
    otpTry.response.status >= 400 &&
    posted.response.status >= 400 &&
    JSON.stringify(before) === JSON.stringify(after) &&
    after.users.length === 1 &&
    after.users[0].id === userId &&
    after.users[0].email_verified === false &&
    after.accounts.length === 1 &&
    after.accounts[0].provider_id === "twitter" &&
    after.sessions.length === 1

  const verifiedEmail = emailAddress("x-verified")
  const verifiedId = await seedXUser(verifiedEmail, true)
  await sendOtp(transcript, verifiedEmail)
  const verified = await signOtp(
    transcript,
    new Jar(),
    verifiedEmail,
    otpFrom(await waitMail(verifiedEmail))
  )
  const kept = await xRows(verifiedEmail)
  const verifiedOk =
    verified.response.status === 200 &&
    kept.users.length === 1 &&
    kept.users[0].id === verifiedId &&
    kept.users[0].email_verified === true &&
    kept.accounts.length === 1 &&
    kept.accounts[0].provider_id === "twitter" &&
    kept.sessions.length >= 1

  record({
    id: "x-only-unverified-blocked",
    ok: blockedOk,
    note: `otp ${otpTry.response.status} magic ${posted.response.status}`,
    transcript,
  })
  record({
    id: "x-verified-email-signin",
    ok: verifiedOk,
    note: `sign ${verified.response.status}`,
    transcript: [],
  })
}

async function caseRateLimit() {
  const transcript = []
  const email = emailAddress("rate")
  const statuses = []
  for (let i = 0; i < 4; i++) {
    const sent = await sendOtp(transcript, email, false)
    statuses.push(sent.response.status)
  }
  record({
    id: "rate-limit",
    ok:
      statuses.slice(0, 3).every((status) => status === 200) &&
      statuses[3] === 429,
    note: statuses.join(","),
    transcript,
  })
}

async function main() {
  if (TOKEN === "") throw new Error("MAIL_CAPTURE_TOKEN is required")
  if (DATABASE_URL === "") throw new Error("DATABASE_URL is required")
  const hidden = await fetch(`${ORIGIN}/api/mail-capture`, {
    headers: { authorization: "Bearer nope" },
  })
  record({
    id: "capture-hidden",
    ok: hidden.status === 404,
    note: `status ${hidden.status}`,
    transcript: [],
  })
  await caseRateLimit()
  await sleep(61_000)
  await caseSignup()
  await caseSignin()
  await caseMagic()
  await mcpFlow("otp")
  await mcpFlow("magic")
  await caseNegative()
  await caseXOnly()
  const summary = results.map(({ id, ok, note }) => ({
    id,
    pass: ok ? "PASS" : "FAIL",
    note,
  }))
  console.log(JSON.stringify(summary, null, 2))
  if (EVIDENCE) {
    await mkdir(EVIDENCE, { recursive: true })
    await writeFile(
      `${EVIDENCE}/summary.json`,
      JSON.stringify(summary, null, 2)
    )
  }
  if (results.some((row) => !row.ok)) process.exitCode = 1
}

await main()
