import assert from "node:assert/strict"
import { chmodSync, mkdtempSync, readdirSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"

import { createLogger, resetLoggerFallbackWarnings } from "./logger"

function captureStdout(): { lines: string[]; restore: () => void } {
  const lines: string[] = []
  const original = process.stdout.write.bind(process.stdout)
  process.stdout.write = ((
    chunk: string | Uint8Array,
    encoding?: BufferEncoding | ((error?: Error | null) => void),
    cb?: (error?: Error | null) => void
  ) => {
    lines.push(
      typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8")
    )
    if (typeof encoding === "function") return original(chunk, encoding)
    return original(chunk, encoding as BufferEncoding, cb)
  }) as typeof process.stdout.write
  return {
    lines,
    restore: () => {
      process.stdout.write = original
    },
  }
}

async function waitFor(
  predicate: () => boolean,
  timeoutMs = 2000
): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  throw new Error("timed out waiting for log output")
}

function parseJsonLines(text: string): Record<string, unknown>[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line) as Record<string, unknown>)
}

test("writes structured JSON to stdout and daily files in LOG_DIR", async () => {
  resetLoggerFallbackWarnings()
  const logDir = mkdtempSync(join(tmpdir(), "kompyutah-logs-"))
  const previousDir = process.env.LOG_DIR
  process.env.LOG_DIR = logDir
  const capture = captureStdout()
  const logger = createLogger({ service: "web", env: "dev" })
  try {
    logger.info("hello", {
      desktopId: "desk_1",
      authorization: "Bearer secret-token",
      email: "user@example.com",
    })
    logger.error("boom", { token: "abc", detail: "user@example.com" })
    await waitFor(() =>
      readdirSync(logDir).some((name) => name.startsWith("app-"))
    )
    const stdout = parseJsonLines(capture.lines.join(""))
    const hello = stdout.find((line) => line.message === "hello")
    assert.ok(hello)
    assert.equal(hello.level, "info")
    assert.equal(hello.service, "web")
    assert.equal(hello.env, "dev")
    assert.equal(hello.desktopId, "desk_1")
    assert.equal(hello.authorization, "[REDACTED]")
    assert.equal(hello.email, "[REDACTED]")
    assert.equal(typeof hello.timestamp, "string")

    const appFile = readdirSync(logDir).find((name) => name.startsWith("app-"))
    const errorFile = readdirSync(logDir).find((name) =>
      name.startsWith("error-")
    )
    assert.ok(appFile)
    assert.ok(errorFile)
    const appLines = parseJsonLines(readFileSync(join(logDir, appFile), "utf8"))
    const errorLines = parseJsonLines(
      readFileSync(join(logDir, errorFile), "utf8")
    )
    assert.equal(
      appLines.some((line) => line.message === "hello"),
      true
    )
    assert.equal(
      appLines.some((line) => line.message === "boom"),
      true
    )
    assert.equal(
      errorLines.some((line) => line.message === "boom"),
      true
    )
    assert.equal(
      errorLines.some((line) => line.message === "hello"),
      false
    )
    const boom = errorLines.find((line) => line.message === "boom")
    assert.equal(boom?.token, "[REDACTED]")
    assert.equal(boom?.detail, "[REDACTED]")
  } finally {
    capture.restore()
    logger.close()
    if (previousDir === undefined) delete process.env.LOG_DIR
    else process.env.LOG_DIR = previousDir
  }
})

test("falls back to stdout when LOG_DIR is unset", () => {
  resetLoggerFallbackWarnings()
  const previousDir = process.env.LOG_DIR
  delete process.env.LOG_DIR
  const capture = captureStdout()
  const logger = createLogger({ service: "scheduler", env: "dev" })
  try {
    logger.info("stdout-only")
    const text = capture.lines.join("")
    assert.match(text, /LOG_DIR unavailable/)
    assert.match(text, /stdout-only/)
  } finally {
    capture.restore()
    logger.close()
    if (previousDir === undefined) delete process.env.LOG_DIR
    else process.env.LOG_DIR = previousDir
  }
})

test("falls back to stdout when LOG_DIR is unwritable", () => {
  resetLoggerFallbackWarnings()
  const parent = mkdtempSync(join(tmpdir(), "kompyutah-logs-ro-"))
  chmodSync(parent, 0o000)
  const previousDir = process.env.LOG_DIR
  process.env.LOG_DIR = join(parent, "nested")
  const capture = captureStdout()
  try {
    const logger = createLogger({ service: "realtime", env: "dev" })
    logger.info("still-up")
    const text = capture.lines.join("")
    assert.match(text, /LOG_DIR unavailable/)
    assert.match(text, /still-up/)
    logger.close()
  } finally {
    capture.restore()
    chmodSync(parent, 0o700)
    if (previousDir === undefined) delete process.env.LOG_DIR
    else process.env.LOG_DIR = previousDir
  }
})
