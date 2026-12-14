import assert from "node:assert/strict"
import test from "node:test"
import { connect, StringCodec, type Msg } from "nats"

import type { HostCapacity } from "@kompyutah/domain"

import { factHostCapacitySubject, parseHostCapacity } from "./index"

const NATS_URL = "nats://127.0.0.1:4222"
const sc = StringCodec()

function connectLocal() {
  return connect({
    servers: NATS_URL,
    timeout: 2000,
    reconnect: false,
  })
}

async function nextMessage(
  iterator: AsyncIterator<Msg>,
  ms: number
): Promise<Msg> {
  let timer: NodeJS.Timeout | undefined
  const pending = iterator.next()
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("receive timed out")), ms)
  })
  try {
    const step = await Promise.race([pending, timeout])
    if (step.done || step.value === undefined) {
      throw new Error("subscription ended")
    }
    return step.value
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

function capacity(hostId: string, running: number): HostCapacity {
  return {
    hostId,
    maxRunning: 4,
    running,
    memAvailableMib: running === 0 ? null : 512,
    vmMemoryMib: 1536,
    vncHost: "127.0.0.1",
    seenAt: "2026-12-14T00:00:00.000Z",
  }
}

test("a second connection receives one host capacity fact", async () => {
  const hostId = `host-${crypto.randomUUID()}`
  const subject = factHostCapacitySubject(hostId)
  const sent = capacity(hostId, 0)
  const publisher = await connectLocal()
  const receiver = await connectLocal()
  try {
    const subscription = receiver.subscribe(subject, { max: 1 })
    await receiver.flush()
    publisher.publish(subject, sc.encode(JSON.stringify(sent)))
    const message = await nextMessage(
      subscription[Symbol.asyncIterator](),
      2000
    )
    const parsed = parseHostCapacity(JSON.parse(sc.decode(message.data)))
    assert.deepEqual(parsed, sent)
    await publisher.flush()
  } finally {
    await publisher.close()
    await receiver.close()
  }
})

test("publish and receive p50 stays under 100 ms", async () => {
  const samples = 20
  const hostId = `host-${crypto.randomUUID()}`
  const subject = factHostCapacitySubject(hostId)
  const publisher = await connectLocal()
  const receiver = await connectLocal()
  const times: number[] = []
  let errors = 0
  try {
    const subscription = receiver.subscribe(subject, { max: samples })
    await receiver.flush()
    const iterator = subscription[Symbol.asyncIterator]()
    for (let i = 0; i < samples; i++) {
      const sent = capacity(hostId, i)
      const start = process.hrtime.bigint()
      publisher.publish(subject, sc.encode(JSON.stringify(sent)))
      try {
        const message = await nextMessage(iterator, 1000)
        const parsed = parseHostCapacity(JSON.parse(sc.decode(message.data)))
        const ms = Number(process.hrtime.bigint() - start) / 1e6
        assert.deepEqual(parsed, sent)
        times.push(ms)
      } catch {
        errors += 1
        break
      }
    }
  } finally {
    await publisher.close()
    await receiver.close()
  }

  const sorted = [...times].sort((a, b) => a - b)
  const p50 = sorted[Math.floor(sorted.length / 2)]
  console.log(
    JSON.stringify({
      label: "nats-publish-receive",
      times: samples,
      errors,
      received: times.length,
      p50Ms: p50 === undefined ? null : Number(p50.toFixed(4)),
      minMs: sorted[0] === undefined ? null : Number(sorted[0].toFixed(4)),
      maxMs:
        sorted[sorted.length - 1] === undefined
          ? null
          : Number(sorted[sorted.length - 1].toFixed(4)),
      samplesMs: times.map((ms) => Number(ms.toFixed(4))),
    })
  )
  assert.equal(errors, 0)
  assert.equal(times.length, samples)
  assert.ok(p50 !== undefined && p50 <= 100, `p50 ${p50} ms exceeds 100 ms`)
})
