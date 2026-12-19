#!/usr/bin/env node
// Times "take control" and "release control" on a real noVNC page: the old
// way (new iframe src, so a reload and a reconnect) against the in-place
// view-only switch. A switch counts as done when the X server sees pointer
// input (take) or stops seeing it (release).
//
// Needs Xvfb, x11vnc, websockify, xdotool, a noVNC tree (NOVNC, default
// /usr/share/novnc), and a playwright install.
// Usage: PLAYWRIGHT=/path/to/node_modules/playwright \
//   node --experimental-strip-types scripts/perf/takeover-view-only.mjs [runs]
import { execFileSync, spawn } from "node:child_process"
import { mkdtempSync, readdirSync, symlinkSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  nextVncFrameSrc,
  setVncFrameViewOnly,
} from "../../apps/web/lib/desktop-console.ts"

const runs = Number(process.argv[2] ?? 20)
const display = ":77"
const vncPort = 5977
const webPort = 6177
const novnc = process.env.NOVNC ?? "/usr/share/novnc"
const origin = `http://127.0.0.1:${webPort}`
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT ?? "playwright"
)

const web = mkdtempSync(join(tmpdir(), "takeover-bench-"))
for (const name of readdirSync(novnc)) {
  symlinkSync(join(novnc, name), join(web, name))
}
writeFileSync(
  join(web, "parent.html"),
  `<!doctype html><body style="margin:0"><iframe id="f" style="width:1000px;height:700px;border:0"></iframe></body>`
)

const children = []
function start(command, args) {
  const child = spawn(command, args, { stdio: "ignore" })
  children.push(child)
  return child
}
function stopAll() {
  for (const child of children) child.kill("SIGKILL")
}
process.on("exit", stopAll)

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const env = { ...process.env, DISPLAY: display }
function pointer() {
  return execFileSync("xdotool", ["getmouselocation"], { env })
    .toString()
    .split(" screen")[0]
}

start("Xvfb", [display, "-screen", "0", "1000x700x24"])
await sleep(1000)
start("x11vnc", [
  "-display", display, "-rfbport", String(vncPort),
  "-forever", "-shared", "-nopw", "-quiet",
])
start("websockify", [`--web=${web}`, String(webPort), `127.0.0.1:${vncPort}`])
await sleep(2000)

const url = (viewOnly) =>
  `${origin}/vnc.html?autoconnect=true&resize=scale&path=/websockify` +
  (viewOnly ? "&view_only=true" : "")

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1000, height: 700 } })
await page.goto(`${origin}/parent.html`)
await page.addScriptTag({
  content: `window.setVncFrameViewOnly = ${setVncFrameViewOnly.toString()}`,
})

async function load(src) {
  await page.evaluate((next) => {
    document.getElementById("f").src = next
  }, src)
}
async function connected(src) {
  await page.waitForFunction((want) => {
    const frame = document.getElementById("f")
    const doc = frame.contentDocument
    return (
      frame.contentWindow?.location.href === want &&
      doc?.documentElement?.classList.contains("noVNC_connected") === true
    )
  }, src)
}
async function inPlace(viewOnly) {
  await page.evaluate(
    (value) => window.setVncFrameViewOnly(document.getElementById("f"), value),
    viewOnly
  )
}

let tick = 0
async function wiggle() {
  tick += 1
  await page.mouse.move(200 + (tick % 50) * 10, 150 + (tick % 40) * 10)
}
/** Milliseconds until pointer input reaches X, or null within `limit`. */
async function untilInput(limit) {
  const startedAt = performance.now()
  const before = pointer()
  while (performance.now() - startedAt < limit) {
    await wiggle()
    await sleep(4)
    if (pointer() !== before) return performance.now() - startedAt
  }
  return null
}
/** Milliseconds until pointer input stops reaching X for 150 ms. */
async function untilBlocked(limit) {
  const startedAt = performance.now()
  let quietSince = performance.now()
  let last = pointer()
  while (performance.now() - startedAt < limit) {
    await wiggle()
    await sleep(4)
    const now = pointer()
    if (now !== last) {
      last = now
      quietSince = performance.now()
    } else if (performance.now() - quietSince >= 150) {
      return quietSince - startedAt
    }
  }
  return null
}

function summary(samples) {
  const sorted = [...samples].sort((a, b) => a - b)
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
  return {
    n: sorted.length,
    medianMs: Math.round(at(0.5)),
    p90Ms: Math.round(at(0.9)),
    minMs: Math.round(sorted[0]),
    maxMs: Math.round(sorted[sorted.length - 1]),
  }
}

const failures = []
function check(name, ok) {
  if (!ok) failures.push(name)
  console.log(`${ok ? "ok" : "FAIL"} - ${name}`)
}

const samples = { reloadTake: [], reloadRelease: [], inPlaceTake: [], inPlaceRelease: [] }

// Old behavior: every toggle is a new iframe src.
for (let i = 0; i < runs; i++) {
  await load(url(true))
  await connected(url(true))
  await load(url(false))
  const take = await untilInput(15_000)
  samples.reloadTake.push(take ?? Infinity)
  const t = performance.now()
  await load(url(true))
  await connected(url(true))
  samples.reloadRelease.push(performance.now() - t)
}

// New behavior: one page load, then the setting flips in place.
await load(url(true))
await connected(url(true))
await page.evaluate(() => {
  document.getElementById("f").contentWindow.benchMarker = true
})
check("watching blocks input", (await untilInput(600)) === null)
for (let i = 0; i < runs; i++) {
  await inPlace(false)
  const take = await untilInput(5_000)
  samples.inPlaceTake.push(take ?? Infinity)
  await inPlace(true)
  const release = await untilBlocked(5_000)
  samples.inPlaceRelease.push(release ?? Infinity)
}
check(
  "every in-place take reached the X server",
  samples.inPlaceTake.every(Number.isFinite)
)
check(
  "every in-place release blocked input",
  samples.inPlaceRelease.every(Number.isFinite)
)
check(
  "the noVNC page never reloaded",
  await page.evaluate(
    () => document.getElementById("f").contentWindow.benchMarker === true
  )
)
check(
  "the console keeps the frame src across a toggle",
  nextVncFrameSrc({ current: url(true), next: url(false), pageOrigin: origin }) ===
    url(true)
)

// A toggle made while noVNC is still booting, replayed the way the console
// does it: apply on load, then again when the page reports a connection.
for (const [startViewOnly, want] of [[true, false], [false, true]]) {
  await load("about:blank")
  await sleep(100)
  await page.evaluate(
    ({ src, want }) =>
      new Promise((resolve) => {
        const frame = document.getElementById("f")
        frame.addEventListener(
          "load",
          () => {
            const root = frame.contentDocument.documentElement
            const apply = () => window.setVncFrameViewOnly(frame, want)
            apply()
            new MutationObserver(() => {
              if (root.classList.contains("noVNC_connected")) apply()
            }).observe(root, { attributes: true, attributeFilter: ["class"] })
            resolve()
          },
          { once: true }
        )
        frame.src = src
      }),
    { src: url(startViewOnly), want }
  )
  await connected(url(startViewOnly))
  await sleep(200)
  const moved = (await untilInput(800)) !== null
  check(
    `a toggle to ${want ? "watching" : "control"} during boot holds after connect`,
    moved === !want
  )
}

const result = Object.fromEntries(
  Object.entries(samples).map(([name, values]) => [name, summary(values)])
)
console.log(JSON.stringify({ runs, result, failures }, null, 2))
await browser.close()
stopAll()
process.exit(failures.length ? 1 : 0)
