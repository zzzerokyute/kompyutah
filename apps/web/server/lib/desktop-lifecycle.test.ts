import assert from "node:assert/strict"
import test from "node:test"

import type * as LifecycleModule from "./desktop-lifecycle"

const {
  activityTouchesDesktop,
  admitRunningDesktop,
  DESKTOP_TRANSITION_GRACE_MS,
  desktopIsIdle,
  desktopSessionEndsAt,
  desktopSessionExpired,
  desktopSessionLimitSeconds,
  memoryReleaseSteps,
  parseMemAvailableMib,
  reconcileDesktopStatus,
  shouldAttachDesktopStream,
  shouldStopDuringReconcile,
  desktopFieldsAfterStop,
  snapshotRowAfterDelete,
  startClaimIsOpen,
} = (await import(
  new URL("./desktop-lifecycle.ts", import.meta.url).href
)) as typeof LifecycleModule

test("a stop keeps the sandbox id so the next start finds the same disk", () => {
  assert.deepEqual(desktopFieldsAfterStop("desk-user"), {
    sandboxId: "desk-user",
    vncUrl: null,
    status: "stopped",
    takeoverActive: false,
    takeoverByUserId: null,
  })
})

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

test("a pause the app asked for stays paused when microsandbox reports crashed", () => {
  for (const dbStatus of ["paused", "pausing"] as const) {
    for (const observed of ["crashed", "stopped"] as const) {
      assert.deepEqual(
        reconcileDesktopStatus({
          dbStatus,
          hasSandboxId: true,
          observed,
        }),
        { status: "paused", clearVnc: true }
      )
    }
  }
  assert.deepEqual(
    reconcileDesktopStatus({
      dbStatus: "pausing",
      hasSandboxId: true,
      observed: "running",
    }),
    { status: "pausing", clearVnc: true }
  )
})

test("reconcile never stops or pauses a sandbox", () => {
  for (const observed of [
    "running",
    "paused",
    "stopped",
    "crashed",
    "missing",
    null,
  ] as const) {
    assert.equal(shouldStopDuringReconcile(observed, "microsandbox"), false)
    assert.equal(shouldStopDuringReconcile(observed, "e2b"), false)
  }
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

test("starting a desktop is refused when the host is at the running cap or short on memory", () => {
  const full = admitRunningDesktop({
    alreadyRunning: false,
    otherLive: 7,
    cap: 7,
    memAvailableMib: 8000,
    vmMemoryMib: 1536,
    headroomMib: 2048,
  })
  assert.equal(full.ok, false)
  if (!full.ok) assert.match(full.message, /already running 7 desktops/)

  const tight = admitRunningDesktop({
    alreadyRunning: false,
    otherLive: 1,
    cap: 7,
    memAvailableMib: 3000,
    vmMemoryMib: 1536,
    headroomMib: 2048,
  })
  assert.equal(tight.ok, false)
  if (!tight.ok) assert.match(tight.message, /Not enough free memory/)

  const attached = admitRunningDesktop({
    alreadyRunning: true,
    otherLive: 7,
    cap: 7,
    memAvailableMib: 100,
    vmMemoryMib: 1536,
    headroomMib: 2048,
  })
  assert.equal(attached.ok, true)

  assert.equal(
    parseMemAvailableMib("MemTotal: 16384 kB\nMemAvailable: 3145728 kB\n"),
    3072
  )
  assert.equal(parseMemAvailableMib("nope"), null)
})

test("a Free boot ends 30 minutes after it starts and a Personal boot 60, whatever the activity", () => {
  const bootedAt = new Date("2026-12-18T10:00:00Z")
  const free = desktopSessionEndsAt(bootedAt, 1800)
  const personal = desktopSessionEndsAt(bootedAt, 3600)
  assert.equal(free?.toISOString(), "2026-12-18T10:30:00.000Z")
  assert.equal(personal?.toISOString(), "2026-12-18T11:00:00.000Z")
  assert.equal(
    desktopSessionExpired(free, new Date("2026-12-18T10:29:59Z")),
    false
  )
  assert.equal(
    desktopSessionExpired(free, new Date("2026-12-18T10:30:00Z")),
    true
  )
  assert.equal(
    desktopSessionExpired(personal, new Date("2026-12-18T10:45:00Z")),
    false
  )
  assert.equal(desktopSessionExpired(null, new Date()), false)
  assert.equal(desktopSessionEndsAt(bootedAt, 0), null)
})

test("a development override can only shorten the plan's session limit", () => {
  assert.equal(desktopSessionLimitSeconds(1800, 120), 120)
  assert.equal(desktopSessionLimitSeconds(1800, 7200), 1800)
  assert.equal(desktopSessionLimitSeconds(3600, null), 3600)
  assert.equal(desktopSessionLimitSeconds(3600, Number.NaN), 3600)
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
  const incident = new Date("2026-12-10T19:24:12Z")
  assert.equal(
    desktopIsIdle(new Date("2026-12-10T19:08:12Z"), incident, idleMs),
    false
  )
  assert.equal(
    desktopIsIdle(new Date("2026-12-10T19:04:12Z"), incident, idleMs),
    true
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

test("a pausing row older than the grace becomes running again while the vm is up", () => {
  const now = new Date("2026-12-13T09:00:00.000Z")
  const stale = new Date(now.getTime() - DESKTOP_TRANSITION_GRACE_MS - 1)
  const fresh = new Date(now.getTime() - 1_000)
  assert.deepEqual(
    reconcileDesktopStatus({
      dbStatus: "pausing",
      hasSandboxId: true,
      observed: "running",
      updatedAt: stale,
      now,
    }),
    { status: "running", clearVnc: false }
  )
  assert.deepEqual(
    reconcileDesktopStatus({
      dbStatus: "pausing",
      hasSandboxId: true,
      observed: "running",
      updatedAt: fresh,
      now,
    }),
    { status: "pausing", clearVnc: true }
  )
})

test("a starting row with no sandbox stays until the grace expires", () => {
  const now = new Date("2026-12-13T09:00:00.000Z")
  const fresh = new Date(now.getTime() - 1_000)
  const stale = new Date(now.getTime() - DESKTOP_TRANSITION_GRACE_MS)
  assert.deepEqual(
    reconcileDesktopStatus({
      dbStatus: "starting",
      hasSandboxId: false,
      observed: null,
      updatedAt: fresh,
      now,
    }),
    { status: "starting", clearVnc: true }
  )
  assert.deepEqual(
    reconcileDesktopStatus({
      dbStatus: "starting",
      hasSandboxId: false,
      observed: null,
      updatedAt: stale,
      now,
    }),
    { status: "error", clearVnc: true }
  )
})

test("a second start is refused only while starting is inside the grace", () => {
  const now = new Date("2026-12-13T09:00:00.000Z")
  assert.equal(
    startClaimIsOpen({
      status: "starting",
      updatedAt: new Date(now.getTime() - 1_000),
      now,
    }),
    false
  )
  assert.equal(
    startClaimIsOpen({
      status: "starting",
      updatedAt: new Date(now.getTime() - DESKTOP_TRANSITION_GRACE_MS),
      now,
    }),
    true
  )
  assert.equal(
    startClaimIsOpen({
      status: "running",
      updatedAt: now,
      now,
    }),
    true
  )
})

test("a checkpoint row stays when delete throws and goes when the snapshot is already gone", () => {
  assert.equal(
    snapshotRowAfterDelete({ configured: true, thrown: true }),
    "keep-row"
  )
  assert.equal(
    snapshotRowAfterDelete({ configured: true, removed: true }),
    "delete-row"
  )
  assert.equal(
    snapshotRowAfterDelete({ configured: true, removed: false }),
    "delete-row"
  )
})

test("an aborted desktop stream does not attach listeners", () => {
  assert.equal(shouldAttachDesktopStream(true), false)
  assert.equal(shouldAttachDesktopStream(false), true)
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
