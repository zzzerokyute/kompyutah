import http from "node:http"

import { startRealtime } from "../../apps/realtime/src/serve"
import {
  closeDesktopFactPublisher,
  publishDesktopFact,
} from "../../apps/web/server/lib/desktop-facts"

const samples = 20
const desktopId = `perf-${crypto.randomUUID()}`
const running = await startRealtime({
  port: 0,
  vnc: "fake",
  appOrigin: "http://localhost:3000",
  authorizeEvents: async () => ({
    ok: true,
    desktopId,
    ownerUserId: "perf-user",
    readOnly: true,
    viewerUserId: "perf-user",
    organizationId: null,
  }),
  syncPayload: async () => ({
    desktop: null,
    auditLogs: [],
    snapshots: [],
    pendingHelp: [],
  }),
  authorizeVnc: async () => ({
    ok: false,
    status: 401,
    code: "UNAUTHORIZED",
    message: "Authentication required",
  }),
})

let body = ""
const waiters = new Map<string, () => void>()

function note(chunk: string) {
  body += chunk
  for (const [id, resolve] of waiters) {
    if (body.includes(id)) {
      waiters.delete(id)
      resolve()
    }
  }
}

const response = await new Promise<http.IncomingMessage>((resolve, reject) => {
  const request = http.get(
    `http://127.0.0.1:${running.port}/api/desktop/events?desktopId=${encodeURIComponent(desktopId)}`,
    (incoming) => {
      incoming.on("data", (chunk: Buffer) => note(chunk.toString("utf8")))
      resolve(incoming)
    }
  )
  request.on("error", reject)
})
if (response.statusCode !== 200) {
  throw new Error(`sse status ${response.statusCode}`)
}

await new Promise<void>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("sync missing")), 2000)
  const ready = () => {
    if (!body.includes("event: sync")) return
    clearTimeout(timer)
    resolve()
  }
  response.on("data", ready)
  ready()
})

const times: number[] = []
let errors = 0
const ids: string[] = []

for (let i = 0; i < samples; i++) {
  const id = `perf-audit-${i}-${crypto.randomUUID()}`
  ids.push(id)
  const seen = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("sse write timed out")),
      1000
    )
    const finish = () => {
      clearTimeout(timer)
      resolve()
    }
    if (body.includes(id)) {
      finish()
      return
    }
    waiters.set(id, finish)
  })
  const start = process.hrtime.bigint()
  try {
    await publishDesktopFact({
      type: "audit",
      desktopId,
      entry: {
        id,
        actor: "system",
        tool: "perf",
        summary: "published",
        status: "ok",
        createdAt: "2026-12-14T00:00:00.000Z",
      },
    })
    await seen
    if (!body.includes(id)) throw new Error("fact missing from sse body")
    times.push(Number(process.hrtime.bigint() - start) / 1e6)
  } catch {
    errors += 1
    waiters.delete(id)
    break
  }
}

response.destroy()
await running.close()
await closeDesktopFactPublisher()

const sorted = [...times].sort((a, b) => a - b)
const p50 = sorted[Math.floor(sorted.length / 2)]
const matched = ids.filter((id) => body.includes(id)).length
const report = {
  label: "publish-to-sse-write",
  times: samples,
  errors,
  received: times.length,
  matchedInBody: matched,
  p50Ms: p50 === undefined ? null : Number(p50.toFixed(4)),
  minMs: sorted[0] === undefined ? null : Number(sorted[0].toFixed(4)),
  maxMs:
    sorted[sorted.length - 1] === undefined
      ? null
      : Number(sorted[sorted.length - 1].toFixed(4)),
  samplesMs: times.map((ms) => Number(ms.toFixed(4))),
}
console.log(JSON.stringify(report))
if (
  errors > 0 ||
  times.length !== samples ||
  matched !== samples ||
  p50 === undefined ||
  p50 > 100
) {
  process.exit(1)
}
