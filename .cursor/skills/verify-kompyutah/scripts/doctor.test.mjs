import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { createServer } from "node:http"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const doctor = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "doctor.sh"
)

function runDoctor(env) {
  return new Promise((resolve) => {
    const child = spawn("bash", [doctor], { env: { ...process.env, ...env } })
    let stderr = ""
    child.stderr.on("data", (chunk) => {
      stderr += chunk
    })
    child.on("close", (code) => resolve({ code, stderr }))
  })
}

test("doctor accepts a server that returns the home marker and rejects a closed port", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "kompyutah-doctor-"))
  const pidfile = path.join(dir, "dev.pid")
  const server = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "text/html" })
    res.end("<h1>kompyutah</h1>")
  })
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  const { port } = server.address()
  await writeFile(pidfile, `${process.pid}\n`)

  try {
    const up = await runDoctor({
      VERIFY_SKIP_DB: "1",
      VERIFY_URL: `http://127.0.0.1:${port}`,
      VERIFY_PORT: String(port),
      VERIFY_PIDFILE: pidfile,
    })
    assert.equal(up.code, 0, up.stderr)

    const down = await runDoctor({
      VERIFY_SKIP_DB: "1",
      VERIFY_URL: "http://127.0.0.1:9",
      VERIFY_PORT: "9",
      VERIFY_PIDFILE: path.join(dir, "missing.pid"),
    })
    assert.notEqual(down.code, 0)
  } finally {
    await new Promise((resolve) => server.close(resolve))
    await rm(dir, { recursive: true, force: true })
  }
})
