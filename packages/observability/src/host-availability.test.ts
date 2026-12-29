import assert from "node:assert/strict"
import test from "node:test"

import {
  createHostHeartbeatAlerter,
  createHostRequestAlerter,
} from "./host-availability"

test("the first empty heartbeat snapshot after start does not alert", () => {
  const alerter = createHostHeartbeatAlerter()
  assert.deepEqual(alerter.note({ knownIds: [], freshIds: [] }), [])
  assert.deepEqual(alerter.note({ knownIds: [], freshIds: [] }), [
    {
      event: "host.unavailable",
      summary: "No desktop host is available.",
      fingerprint: "host.unavailable",
    },
  ])
  assert.deepEqual(alerter.note({ knownIds: [], freshIds: [] }), [])
})

test("stale heartbeats alert once and recovery alerts once", () => {
  const alerter = createHostHeartbeatAlerter()
  assert.deepEqual(alerter.note({ knownIds: ["a"], freshIds: ["a"] }), [])
  assert.deepEqual(alerter.note({ knownIds: ["a"], freshIds: [] }), [
    {
      event: "host.heartbeat.stale",
      summary: "Every known desktop host heartbeat is stale.",
      fingerprint: "host.heartbeat.stale",
    },
  ])
  assert.deepEqual(alerter.note({ knownIds: ["a"], freshIds: [] }), [])
  assert.deepEqual(alerter.note({ knownIds: ["a"], freshIds: ["a"] }), [
    {
      event: "host.recovered",
      summary: "A desktop host heartbeat is fresh again.",
      fingerprint: "host.recovered",
    },
  ])
})

test("one stale host alerts while another host stays fresh", () => {
  const alerter = createHostHeartbeatAlerter()
  assert.deepEqual(
    alerter.note({ knownIds: ["a", "b"], freshIds: ["a", "b"] }),
    []
  )
  assert.deepEqual(alerter.note({ knownIds: ["a", "b"], freshIds: ["a"] }), [
    {
      event: "host.heartbeat.stale",
      summary: "A desktop host heartbeat went stale.",
      fingerprint: "host.heartbeat.stale",
    },
  ])
  assert.deepEqual(alerter.note({ knownIds: ["a", "b"], freshIds: ["a"] }), [])
})

test("host RPC alerts on the unavailable transition and on recovery", () => {
  const alerter = createHostRequestAlerter()
  assert.equal(alerter.available(), null)
  assert.deepEqual(alerter.unavailable(), {
    event: "host.unavailable",
    summary: "No desktop host is available.",
    fingerprint: "host.unavailable",
  })
  assert.equal(alerter.unavailable(), null)
  assert.deepEqual(alerter.available(), {
    event: "host.recovered",
    summary: "The desktop host answered again.",
    fingerprint: "host.recovered",
  })
  assert.equal(alerter.available(), null)
})
