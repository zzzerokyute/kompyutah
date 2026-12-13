import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"

import { createRustfsSnapshotBucket } from "./snapshot-store"

const endpoint = process.env.RUSTFS_ENDPOINT ?? "http://127.0.0.1:9000"
const accessKey = process.env.RUSTFS_ACCESS_KEY ?? "kompyutah"
const secretKey = process.env.RUSTFS_SECRET_KEY ?? "kompyutah-rustfs-dev"
const fixtureId = "live-fixture"
const perfId = "perf-8mib"
const eightMib = 8 * 1024 * 1024

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex")
}

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false
  for (let index = 0; index < left.byteLength; index += 1) {
    if (left[index] !== right[index]) return false
  }
  return true
}

const health = await fetch(`${endpoint}/health/ready`)
if (!health.ok) {
  throw new Error(`rustfs health ${health.status}`)
}
await health.body?.cancel()

const bucket = createRustfsSnapshotBucket({
  endpoint,
  accessKey,
  secretKey,
})
await bucket.ensureBucket()

const fixture = new TextEncoder().encode("kompyutah-snapshot-fixture")
await bucket.put(fixtureId, fixture)
const fixtureAgain = new TextEncoder().encode("kompyutah-snapshot-fixture-2")
await bucket.put(fixtureId, fixtureAgain)
const fixtureCount = await bucket.count(fixtureId)
const readFixture = await bucket.get(fixtureId)
if (!readFixture) throw new Error("fixture object missing")
const fixtureEqual = sameBytes(readFixture, fixtureAgain)
await bucket.delete(fixtureId)
const afterDelete = await bucket.get(fixtureId)
const countAfterDelete = await bucket.count(fixtureId)

const payload = new Uint8Array(eightMib)
for (let index = 0; index < payload.byteLength; index += 1) {
  payload[index] = index % 251
}
const load = execFileSync("uptime", { encoding: "utf8" }).trim()
await bucket.delete(perfId)
const started = performance.now()
await bucket.put(perfId, payload)
const elapsedMs = performance.now() - started
await bucket.put(perfId, payload)
const objectCount = await bucket.count(perfId)
const readPerf = await bucket.get(perfId)
if (!readPerf) throw new Error("perf object missing")
const perfEqual = sameBytes(readPerf, payload)
await bucket.delete(perfId)

const report = {
  health: health.status,
  fixtureEqual,
  fixtureBytes: readFixture.byteLength,
  fixtureSha256: sha256(readFixture),
  expectedFixtureSha256: sha256(fixtureAgain),
  fixtureCount,
  goneAfterDelete: afterDelete === null && countAfterDelete === 0,
  elapsedMs,
  objectCount,
  readByteLength: readPerf.byteLength,
  perfEqual,
  perfSha256: sha256(readPerf),
  expectedPerfSha256: sha256(payload),
  errors: 0,
  load,
}
console.log(JSON.stringify(report))

if (
  !fixtureEqual ||
  fixtureCount !== 1 ||
  afterDelete !== null ||
  countAfterDelete !== 0 ||
  elapsedMs >= 2000 ||
  objectCount !== 1 ||
  readPerf.byteLength !== eightMib ||
  !perfEqual
) {
  process.exitCode = 1
}
