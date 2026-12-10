import assert from "node:assert/strict"
import test from "node:test"

import type * as LifecycleModule from "./desktop-lifecycle"

const {
  activityTouchesDesktop,
  desktopIsIdle,
  memoryReleaseSteps,
  reconcileDesktopStatus,
} = (await import(
  new URL("./desktop-lifecycle.ts", import.meta.url).href
)) as typeof LifecycleModule

test("a running row with a crashed or missing vm becomes error and can be opened again", () => {
  assert.deepEqual(
    reconcileDesktopStatus({
      dbStatus: "running",
      hasSandboxId: true,
      observed: "crashed",
    }),
    { status: "error", clearVnc: true }
  )
  assert.deepEqual(
    reconcileDesktopStatus({
      dbStatus: "paused",
      hasSandboxId: true,
      observed: "missing",
    }),
    { status: "error", clearVnc: true }
  )
  assert.deepEqual(
    reconcileDesktopStatus({
      dbStatus: "running",
      hasSandboxId: false,
      observed: null,
    }),
    { status: "error", clearVnc: true }
  )
})

test("a live vm stays running and a stopped-but-kept vm stays paused", () => {
  assert.deepEqual(
    reconcileDesktopStatus({
      dbStatus: "error",
      hasSandboxId: true,
      observed: "running",
    }),
    { status: "running", clearVnc: false }
  )
  assert.deepEqual(
    reconcileDesktopStatus({
      dbStatus: "running",
      hasSandboxId: true,
      observed: "stopped",
    }),
    { status: "paused", clearVnc: true }
  )
  assert.deepEqual(
    reconcileDesktopStatus({
      dbStatus: "paused",
      hasSandboxId: true,
      observed: "paused",
    }),
    { status: "paused", clearVnc: true }
  )
})

test("a running desktop pauses after the idle window, and a fresh agent action resets it", () => {
  const now = new Date("2026-12-10T16:30:00Z")
  const idleMs = 20 * 60 * 1000
  assert.equal(
    desktopIsIdle(new Date("2026-12-10T16:09:00Z"), now, idleMs),
    true
  )
  assert.equal(
    desktopIsIdle(new Date("2026-12-10T16:20:00Z"), now, idleMs),
    false
  )
  assert.equal(desktopIsIdle(null, now, idleMs), true)
  assert.equal(desktopIsIdle(null, now, 0), false)
})

test("agent and human desktop actions count as activity, system bookkeeping does not", () => {
  assert.equal(activityTouchesDesktop("agent"), true)
  assert.equal(activityTouchesDesktop("human"), true)
  assert.equal(activityTouchesDesktop("system"), false)
})

test("pause frees a resident vm by stopping it, including a legacy resident pause", () => {
  assert.equal(memoryReleaseSteps("running"), "stop")
  assert.equal(memoryReleaseSteps("paused"), "resume-then-stop")
  assert.equal(memoryReleaseSteps("stopped"), "none")
  assert.equal(memoryReleaseSteps("missing"), "none")
  assert.equal(memoryReleaseSteps("crashed"), "stop")
})

test("reconcile is idempotent and does not invent a sandbox for a stopped desktop", () => {
  const stopped = reconcileDesktopStatus({
    dbStatus: "stopped",
    hasSandboxId: false,
    observed: null,
  })
  assert.deepEqual(stopped, { status: "stopped", clearVnc: true })
  assert.deepEqual(
    reconcileDesktopStatus({
      dbStatus: stopped.status,
      hasSandboxId: false,
      observed: null,
    }),
    stopped
  )
})
