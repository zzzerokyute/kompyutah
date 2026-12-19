// Sign up a fresh Free user, open /desktop, start the desktop, and wait for a real
// microsandbox guest: the noVNC canvas painting real pixels, and the desktop row
// in Postgres in the running state. The msb listing is taken on the agent machine
// (scripts/msb-proof.sh) unless msb is on this machine's PATH.
//   bash scripts/drive.sh desktop-msb
import { execFileSync } from "node:child_process"
import path from "node:path"

import {
  ORIGIN,
  evidenceDir,
  makeLog,
  openBrowser,
  pg,
  save,
  shot,
  signUp,
  userIdFor,
} from "./lib.mjs"

const BOOT_TIMEOUT_MS = Number(process.env.DESKTOP_BOOT_TIMEOUT_MS ?? 300_000)
// Test hook: answer the frame's noVNC page with the VNC proxy's own 502 body for the
// first N seconds after the start click, as when the guest's display is not up yet.
const DISPLAY_BLOCK_S = Number(process.env.DESKTOP_DISPLAY_BLOCK_S ?? 0)
// Development only: shorten the plan's session limit to N seconds (a cookie `next dev`
// honours), then wait for the scheduler to pause the desktop.
const SESSION_LIMIT_S = Number(process.env.DESKTOP_SESSION_LIMIT_S ?? 0)
const SESSION_LIMIT_COOKIE = "kompyutah-dev-session-limit"
const UNREACHABLE_BODY = JSON.stringify({
  code: "VNC_UPSTREAM_UNREACHABLE",
  message: "Desktop display is not reachable.",
})

// `timestamp without time zone` columns hold UTC wall-clock time (drizzle writes
// toISOString()). node-postgres would parse them as this machine's local time, so read
// them as text and mark them UTC.
const utc = (column) => `to_char(${column}, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`

export async function desktopRow(userId) {
  const client = new (pg().Client)({
    connectionString: process.env.DATABASE_URL,
  })
  await client.connect()
  try {
    const { rows } = await client.query(
      `select d.id, d.status, d.sandbox_id, d.vnc_port, d.host_id, h.vnc_host,
              ${utc("d.updated_at")} as updated_at,
              ${utc("d.last_active_at")} as last_active_at,
              d.session_ends_at
         from desktop d left join host h on h.id = d.host_id
        where d.user_id = $1`,
      [userId]
    )
    return rows[0] ?? null
  } finally {
    await client.end()
  }
}

// Seconds from the boot (the row's last_active_at, written with the deadline) to
// session_ends_at: the plan's session limit as the product applied it.
export function sessionLimitSecondsOf(row) {
  if (!row?.session_ends_at || !row?.last_active_at) return null
  const ms =
    new Date(row.session_ends_at).getTime() -
    new Date(row.last_active_at).getTime()
  return Math.round(ms / 1000)
}

// Sample the noVNC canvas on a grid. A connected but blank framebuffer is one colour.
// The guest's wallpaper, top bar and dock give many.
async function canvasStats(frame) {
  return frame.evaluate(() => {
    const canvas = document.querySelector("#noVNC_container canvas, canvas")
    if (!canvas || canvas.width < 100 || canvas.height < 100) return null
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) return null
    const colours = new Set()
    for (let y = 5; y < canvas.height; y += Math.floor(canvas.height / 24)) {
      for (let x = 5; x < canvas.width; x += Math.floor(canvas.width / 32)) {
        const [r, g, b] = ctx.getImageData(x, y, 1, 1).data
        colours.add(`${r >> 3},${g >> 3},${b >> 3}`)
      }
    }
    return {
      width: canvas.width,
      height: canvas.height,
      distinctColours: colours.size,
      connected: document.documentElement.classList.contains("noVNC_connected"),
    }
  })
}

async function probe(url) {
  const started = Date.now()
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) })
    return { url, status: response.status, ms: Date.now() - started }
  } catch (error) {
    return {
      url,
      error: String(error.cause?.code ?? error.message),
      ms: Date.now() - started,
    }
  }
}

// When the frame shows no noVNC: what the iframe loaded, the desktop row, and whether
// noVNC answers right now on the guest's published port and through the app's proxy.
async function frameDiagnosis(page, frameSelector, userId) {
  const src = await page
    .locator(frameSelector)
    .getAttribute("src")
    .catch(() => null)
  const row = await desktopRow(userId).catch(() => null)
  const direct =
    row?.vnc_host && row?.vnc_port
      ? await probe(`http://${row.vnc_host}:${row.vnc_port}/vnc.html`)
      : null
  let proxied = null
  if (src) {
    const url = new URL(src, ORIGIN).toString()
    const started = Date.now()
    const response = await page.request
      .get(url, { timeout: 5000 })
      .catch((error) => ({ error }))
    proxied = response.error
      ? {
          url,
          error: String(response.error.message).slice(0, 200),
          ms: Date.now() - started,
        }
      : {
          url,
          status: response.status(),
          body: (await response.text()).slice(0, 200),
          ms: Date.now() - started,
        }
  }
  return {
    at: new Date().toISOString(),
    iframeSrc: src,
    row,
    noVncDirect: direct,
    noVncThroughApp: proxied,
  }
}

// While the display is blocked: the console should show its connecting state, and
// after its bounded wait an error with a retry button. Retry is clicked only once the
// block is over. The old console shows neither and puts the 502 body in the frame.
async function watchDisplayBlock({
  page,
  dir,
  log,
  startedAt,
  frameSelector,
  blockEnd,
}) {
  const seconds = () => Math.round((Date.now() - startedAt) / 1000)
  const seen = { connectingAt: null, unreachableAt: null, retryClickedAt: null }
  const connecting = page.getByTestId("desktop-display-connecting")
  const unreachable = page.getByTestId("desktop-display-unreachable")
  const deadline = startedAt + BOOT_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (
      seen.connectingAt === null &&
      (await connecting.isVisible().catch(() => false))
    ) {
      seen.connectingAt = seconds()
      log(`display connecting state shown at ${seen.connectingAt}s`)
      await shot(page, dir, "1b-display-connecting")
    }
    if (await unreachable.isVisible().catch(() => false)) {
      seen.unreachableAt = seconds()
      log(`display error shown at ${seen.unreachableAt}s`)
      await shot(page, dir, "1c-display-unreachable")
      while (Date.now() < blockEnd()) await page.waitForTimeout(1000)
      await page.getByTestId("desktop-display-retry").click()
      seen.retryClickedAt = seconds()
      log(`clicked retry display at ${seen.retryClickedAt}s`)
      break
    }
    if (
      await page
        .locator(frameSelector)
        .isVisible()
        .catch(() => false)
    )
      break
    await page.waitForTimeout(500)
  }
  return seen
}

// Poll the row until the scheduler moves it out of `running`.
async function waitForSessionLimit({ page, dir, log, userId, startedAt }) {
  const timeline = []
  const first = await desktopRow(userId)
  const deadline = Date.now() + (SESSION_LIMIT_S + 240) * 1000
  let row = first
  while (Date.now() < deadline) {
    row = await desktopRow(userId)
    const status = row?.status ?? null
    if (timeline.at(-1)?.status !== status) {
      timeline.push({ at: new Date().toISOString(), status })
      log(`row status ${status}`)
    }
    if (status !== "running") break
    await page.waitForTimeout(5000)
  }
  const left = row?.status !== "running" ? timeline.at(-1).at : null
  const endsAt = first?.session_ends_at ? new Date(first.session_ends_at) : null
  const result = {
    limitSeconds: SESSION_LIMIT_S,
    clickedAt: new Date(startedAt).toISOString(),
    sessionEndsAt: endsAt?.toISOString() ?? null,
    leftRunningAt: left,
    secondsAfterLimit:
      left && endsAt
        ? Math.round((new Date(left).getTime() - endsAt.getTime()) / 1000)
        : null,
    finalRow: row,
    timeline,
  }
  save(dir, "session-limit.json", result)
  await page.reload()
  await page.waitForTimeout(3000)
  await shot(page, dir, "4-after-session-limit")
  return result
}

export async function driveDesktop({ page, log, dir, userId }) {
  await page.goto(`${ORIGIN}/desktop`)
  await page.waitForURL(`${ORIGIN}/desktop`, { timeout: 30_000 })
  const start = page.getByRole("button", { name: /^(start|resume) desktop$/ })
  const frameSelector = 'iframe[title="Kompyutah Cloud Desktop"]'
  await Promise.race([
    start.waitFor({ timeout: 60_000 }),
    page.locator(frameSelector).waitFor({ timeout: 60_000 }),
  ])
  await shot(page, dir, "1-desktop-before")
  if (SESSION_LIMIT_S > 0) {
    await page
      .context()
      .addCookies([
        {
          name: SESSION_LIMIT_COOKIE,
          value: String(SESSION_LIMIT_S),
          url: ORIGIN,
        },
      ])
    log(`session limit cookie set to ${SESSION_LIMIT_S}s`)
  }
  const blocked = []
  let blockUntil = 0
  if (DISPLAY_BLOCK_S > 0) {
    await page.route("**/api/desktop/vnc/*/vnc.html*", async (route) => {
      if (Date.now() < blockUntil) {
        blocked.push(new Date().toISOString())
        await route.fulfill({
          status: 502,
          contentType: "application/json",
          body: UNREACHABLE_BODY,
        })
        return
      }
      await route.fallback()
    })
  }
  const startedAt = Date.now()
  blockUntil = startedAt + DISPLAY_BLOCK_S * 1000
  if (await start.isVisible()) {
    await start.click()
    log("clicked start desktop")
  } else {
    log("desktop already running")
  }

  const display =
    DISPLAY_BLOCK_S > 0
      ? await watchDisplayBlock({
          page,
          dir,
          log,
          startedAt,
          frameSelector,
          blockEnd: () => blockUntil,
        })
      : null
  if (display) display.blockedLoads = blocked
  await page.locator(frameSelector).waitFor({ timeout: BOOT_TIMEOUT_MS })
  log(`iframe present after ${Math.round((Date.now() - startedAt) / 1000)}s`)
  // The console sets the iframe src once. If that first load is not noVNC (for example
  // a 502 JSON body from the VNC proxy), the user sees it until they reload. Record the
  // body, reload, and count it: a reload is a finding, not a pass condition.
  const reloads = []
  let stats = null
  const deadline = Date.now() + BOOT_TIMEOUT_MS
  let lastReload = Date.now()
  while (Date.now() < deadline) {
    const handle = await page
      .locator(frameSelector)
      .elementHandle()
      .catch(() => null)
    const frame = handle ? await handle.contentFrame() : null
    stats = frame ? await canvasStats(frame).catch(() => null) : null
    if (stats?.connected && stats.distinctColours >= 8) break
    if (
      !stats &&
      frame &&
      Date.now() - lastReload > 20_000 &&
      reloads.length < 3
    ) {
      const body = await frame
        .evaluate(() => document.body?.innerText?.slice(0, 500) ?? "")
        .catch(() => "")
      reloads.push({
        afterSeconds: Math.round((Date.now() - startedAt) / 1000),
        iframeBody: body,
        ...(await frameDiagnosis(page, frameSelector, userId)),
      })
      log(
        `iframe has no noVNC canvas, body ${JSON.stringify(body)}; reloading the page`
      )
      await shot(page, dir, `reload-${reloads.length}`)
      await page.reload()
      await page.locator(frameSelector).waitFor({ timeout: 60_000 })
      lastReload = Date.now()
      continue
    }
    await page.waitForTimeout(2000)
  }
  const bootSeconds = Math.round((Date.now() - startedAt) / 1000)
  log(`canvas ${JSON.stringify(stats)} after ${bootSeconds}s`)
  await page.waitForTimeout(1500)
  await shot(page, dir, "2-desktop-running")
  await page
    .locator(frameSelector)
    .screenshot({ path: path.join(dir, "3-live-frame.png") })

  const row = await desktopRow(userId)
  save(dir, "desktop-row.json", row)
  log(`desktop row ${JSON.stringify(row)}`)

  const live = Boolean(stats?.connected && stats.distinctColours >= 8)
  return { stats, row, live, bootSeconds, reloads, display, startedAt }
}

function msbListing(sandboxId, dir, log) {
  try {
    const listing = execFileSync("msb", ["ls"], { encoding: "utf8" })
    save(dir, "msb-ls.txt", listing)
    const listed = listing.split("\n").some((line) => line.includes(sandboxId))
    log(`msb ls ${listed ? "lists" : "does not list"} ${sandboxId}`)
    return listed
  } catch {
    log(
      `msb is not on this machine. On the agent machine run: bash .cursor/skills/verify-kompyutah/scripts/msb-proof.sh ${sandboxId}`
    )
    return null
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = evidenceDir("desktop-msb")
  const log = makeLog(dir)
  const { page, close } = await openBrowser(dir)
  let verdict = 1
  try {
    const email = await signUp(page, log)
    const userId = await userIdFor(email)
    const result = await driveDesktop({ page, log, dir, userId })
    const running =
      result.row?.status === "running" && Boolean(result.row?.sandbox_id)
    const listed = running ? msbListing(result.row.sandbox_id, dir, log) : false
    const summary = {
      email,
      userId,
      plan: "free",
      liveFrame: result.live,
      canvas: result.stats,
      rowRunning: running,
      sandboxId: result.row?.sandbox_id ?? null,
      vncHost: result.row?.vnc_host ?? null,
      vncPort: result.row?.vnc_port ?? null,
      msbListed: listed,
      bootSeconds: result.bootSeconds,
      reloadsNeeded: result.reloads,
      // Free's sandboxTimeoutSeconds, or the development override.
      sessionLimitSeconds: sessionLimitSecondsOf(result.row),
      ...(result.display
        ? { displayBlock: { seconds: DISPLAY_BLOCK_S, ...result.display } }
        : {}),
    }
    const expectedLimit = SESSION_LIMIT_S > 0 ? SESSION_LIMIT_S : 1800
    let limitOk =
      summary.sessionLimitSeconds !== null &&
      Math.abs(summary.sessionLimitSeconds - expectedLimit) <= 60
    if (SESSION_LIMIT_S > 0 && running) {
      const limit = await waitForSessionLimit({
        page,
        dir,
        log,
        userId,
        startedAt: result.startedAt,
      })
      summary.sessionLimit = {
        limitSeconds: limit.limitSeconds,
        sessionEndsAt: limit.sessionEndsAt,
        leftRunningAt: limit.leftRunningAt,
        secondsAfterLimit: limit.secondsAfterLimit,
        finalStatus: limit.finalRow?.status ?? null,
      }
      limitOk = limitOk && limit.finalRow?.status === "paused"
    }
    save(dir, "summary.json", summary)
    verdict =
      result.live &&
      running &&
      listed !== false &&
      result.reloads.length === 0 &&
      limitOk
        ? 0
        : 1
    log(
      `${verdict === 0 ? "PASS" : "FAIL"} desktop-msb ${JSON.stringify(summary)}`
    )
    if (listed === null) log("msb listing still owed from the agent machine")
  } catch (error) {
    log(`FAIL desktop-msb ${error.stack ?? error}`)
    await shot(page, dir, "error").catch(() => {})
  } finally {
    await close()
    console.log(`evidence: ${dir}`)
  }
  process.exit(verdict)
}
