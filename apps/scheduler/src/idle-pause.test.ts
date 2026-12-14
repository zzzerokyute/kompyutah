import assert from "node:assert/strict"
import test from "node:test"

import { pauseIdleDesktop, rejectHostPauseReply } from "./idle-pause"

function captureError(run: () => Promise<unknown>): Promise<string[]> {
  const lines: string[] = []
  const original = console.error
  console.error = (line?: unknown) => {
    lines.push(String(line))
  }
  return run().finally(() => {
    console.error = original
  }).then(() => lines)
}

test("a host pause error keeps the host code and does not count as paused", async () => {
  let outcome = ""
  const lines = await captureError(async () => {
    outcome = await pauseIdleDesktop({
      desktopId: "desktop-1",
      sandboxId: "desk-user",
      publish: async () => {
        rejectHostPauseReply({
          failed: true,
          code: "MSB_NOT_FOUND",
          detail: "Microsandbox desktop desk-user does not exist",
        })
      },
    })
  })
  assert.equal(outcome, "failed")
  const logged = JSON.parse(lines[0] ?? "{}") as {
    code?: string
    hostCode?: string
    detail?: string
  }
  assert.equal(logged.code, "IDLE_PAUSE_FAILED")
  assert.equal(logged.hostCode, "MSB_NOT_FOUND")
  assert.match(logged.detail ?? "", /does not exist/)
})

test("a host pause error with message and status keeps the host code", async () => {
  const lines = await captureError(() =>
    pauseIdleDesktop({
      desktopId: "desktop-1",
      sandboxId: "desk-user",
      publish: async () => {
        rejectHostPauseReply({
          code: "MSB_NOT_FOUND",
          message: "Microsandbox desktop desk-user does not exist",
          status: 404,
        })
      },
    })
  )
  const logged = JSON.parse(lines[0] ?? "{}") as { hostCode?: string }
  assert.equal(logged.hostCode, "MSB_NOT_FOUND")
})

test("a missing sandbox id is not reported as a host error", async () => {
  const lines = await captureError(() =>
    pauseIdleDesktop({
      desktopId: "desktop-1",
      sandboxId: null,
      publish: async () => {
        throw new Error("publish should not run")
      },
    })
  )
  const logged = JSON.parse(lines[0] ?? "{}") as {
    detail?: string
    hostCode?: string
  }
  assert.equal(logged.detail, "desktop has no sandbox_id")
  assert.equal(logged.hostCode, undefined)
})
