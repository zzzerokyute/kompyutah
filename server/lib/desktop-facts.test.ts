import assert from "node:assert/strict"
import test from "node:test"
import { connect, StringCodec, type Msg } from "nats"

import { factDesktopSubject } from "@kompyutah/contracts"

import {
  closeDesktopFactPublisher,
  parseDesktopFact,
  publishDesktopFact,
} from "./desktop-facts"

const sc = StringCodec()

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

test("a second connection receives one published desktop fact", async () => {
  const desktopId = `desk-${crypto.randomUUID()}`
  const subject = factDesktopSubject(desktopId)
  const sent = {
    type: "audit" as const,
    desktopId,
    entry: {
      id: "audit-1",
      actor: "system",
      tool: "desktop.test",
      summary: "published",
      status: "ok",
      createdAt: "2026-12-14T00:00:00.000Z",
    },
  }
  const receiver = await connect({
    servers: "nats://127.0.0.1:4222",
    timeout: 2000,
    reconnect: false,
  })
  try {
    const subscription = receiver.subscribe(subject, { max: 1 })
    await receiver.flush()
    await publishDesktopFact(sent)
    const message = await nextMessage(
      subscription[Symbol.asyncIterator](),
      2000
    )
    const parsed = parseDesktopFact(JSON.parse(sc.decode(message.data)))
    assert.equal(message.subject, subject)
    assert.deepEqual(parsed, {
      type: "audit",
      desktopId,
      entry: sent.entry,
    })
  } finally {
    await receiver.close()
    await closeDesktopFactPublisher()
  }
})
