import assert from "node:assert/strict"
import test from "node:test"

import { createDiscordNotifier } from "./discord"
import { REDACTED } from "./redact"

type Call = { url: string; body: Record<string, unknown> }

function mockFetch(handler?: (url: string) => Promise<Response> | Response) {
  const calls: Call[] = []
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input)
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<
      string,
      unknown
    >
    calls.push({ url, body })
    if (handler) return handler(url)
    return new Response("ok", { status: 204 })
  }
  return { calls, fetchImpl }
}

function withEnv(
  values: Record<string, string | undefined>,
  run: () => Promise<void>
): Promise<void> {
  const previous = new Map<string, string | undefined>()
  for (const [key, value] of Object.entries(values)) {
    previous.set(key, process.env[key])
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  return run().finally(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
}

const HOOKS = {
  DISCORD_WEBHOOK_OPS: "https://discord.example/ops",
  DISCORD_WEBHOOK_DEV: "https://discord.example/dev",
  DISCORD_WEBHOOK_SECURITY: "https://discord.example/security",
  DISCORD_PING_DEV_ROLE_ID: "dev-role",
  DISCORD_PING_OPS_ROLE_ID: "ops-role",
}

test("routes the four levels to the right webhooks and pings", async () => {
  await withEnv(HOOKS, async () => {
    const { calls, fetchImpl } = mockFetch()
    const notifier = createDiscordNotifier({
      service: "web",
      env: "nightly",
      fetch: fetchImpl,
    })
    await notifier.notify({ level: "IMPORTANT", event: "boot.ok" })
    await notifier.notify({ level: "WARNING", event: "disk.high" })
    await notifier.notify({
      level: "WARNING",
      event: "auth.spike",
      channel: "security",
    })
    await notifier.notify({ level: "ERROR", event: "api.5xx" })
    await notifier.notify({ level: "FATAL", event: "process.crash" })

    assert.deepEqual(
      calls.map((call) => call.url),
      [
        HOOKS.DISCORD_WEBHOOK_OPS,
        HOOKS.DISCORD_WEBHOOK_OPS,
        HOOKS.DISCORD_WEBHOOK_SECURITY,
        HOOKS.DISCORD_WEBHOOK_DEV,
        HOOKS.DISCORD_WEBHOOK_OPS,
        HOOKS.DISCORD_WEBHOOK_SECURITY,
      ]
    )
    assert.equal(calls[0]?.body.content, undefined)
    assert.equal(calls[1]?.body.content, undefined)
    assert.equal(calls[2]?.body.content, undefined)
    assert.equal(calls[3]?.body.content, "<@&dev-role>")
    assert.equal(calls[4]?.body.content, "<@&ops-role> <@&dev-role>")
    const important = (
      calls[0]?.body.embeds as { color: number }[] | undefined
    )?.[0]
    const warning = (
      calls[1]?.body.embeds as { color: number }[] | undefined
    )?.[0]
    const error = (
      calls[3]?.body.embeds as { color: number }[] | undefined
    )?.[0]
    const fatal = (
      calls[4]?.body.embeds as { color: number }[] | undefined
    )?.[0]
    assert.equal(important?.color, 0x22c55e)
    assert.equal(warning?.color, 0xeab308)
    assert.equal(error?.color, 0xf97316)
    assert.equal(fatal?.color, 0xef4444)
  })
})

test("dedupes within the window and reports suppressedCount after it", async () => {
  await withEnv(HOOKS, async () => {
    const { calls, fetchImpl } = mockFetch()
    let now = 1_000
    const notifier = createDiscordNotifier({
      service: "web",
      env: "dev",
      fetch: fetchImpl,
      now: () => now,
      dedupeWindowMs: 300_000,
    })
    await notifier.notify({
      level: "ERROR",
      event: "desktop.provision",
      fingerprint: "desk-1",
    })
    await notifier.notify({
      level: "ERROR",
      event: "desktop.provision",
      fingerprint: "desk-1",
    })
    await notifier.notify({
      level: "ERROR",
      event: "desktop.provision",
      fingerprint: "desk-1",
    })
    assert.equal(calls.length, 1)
    now += 300_000
    await notifier.notify({
      level: "ERROR",
      event: "desktop.provision",
      fingerprint: "desk-1",
    })
    assert.equal(calls.length, 2)
    const fields = (
      calls[1]?.body.embeds as
        | { fields: { name: string; value: string }[] }[]
        | undefined
    )?.[0]?.fields
    assert.equal(
      fields?.find((entry) => entry.name === "suppressedCount")?.value,
      "2"
    )
  })
})

test("redacts secrets and emails from Discord payloads", async () => {
  await withEnv(HOOKS, async () => {
    const { calls, fetchImpl } = mockFetch()
    const notifier = createDiscordNotifier({
      service: "web",
      env: "prod",
      fetch: fetchImpl,
    })
    await notifier.notify({
      level: "ERROR",
      event: "billing.sync",
      summary:
        "Bearer abc.def failed for user@example.com wallet 0x1111111111111111111111111111111111111111",
      paymentId: "pay_1",
    })
    const encoded = JSON.stringify(calls[0]?.body)
    assert.equal(encoded.includes("user@example.com"), false)
    assert.equal(encoded.includes("abc.def"), false)
    assert.equal(
      encoded.includes("0x1111111111111111111111111111111111111111"),
      false
    )
    assert.equal(encoded.includes(REDACTED), true)
    assert.equal(encoded.includes("pay_1"), true)
  })
})

test("never throws when Discord times out or returns 500", async () => {
  await withEnv(HOOKS, async () => {
    const timeoutFetch: typeof fetch = async (_input, init) => {
      const signal = init?.signal
      await new Promise((_, reject) => {
        const timer = setTimeout(() => reject(new Error("late")), 10_000)
        signal?.addEventListener("abort", () => {
          clearTimeout(timer)
          reject(Object.assign(new Error("aborted"), { name: "AbortError" }))
        })
      })
      return new Response("late", { status: 200 })
    }
    const timeoutNotifier = createDiscordNotifier({
      service: "web",
      env: "dev",
      fetch: timeoutFetch,
    })
    await timeoutNotifier.notify({ level: "ERROR", event: "timeout.case" })

    const { fetchImpl } = mockFetch(() => new Response("nope", { status: 500 }))
    const failNotifier = createDiscordNotifier({
      service: "web",
      env: "dev",
      fetch: fetchImpl,
    })
    await failNotifier.notify({ level: "FATAL", event: "http.500" })
  })
})

test("is a no-op when webhook env vars are unset", async () => {
  await withEnv(
    {
      DISCORD_WEBHOOK_OPS: undefined,
      DISCORD_WEBHOOK_DEV: undefined,
      DISCORD_WEBHOOK_SECURITY: undefined,
    },
    async () => {
      const { calls, fetchImpl } = mockFetch()
      const notifier = createDiscordNotifier({
        service: "web",
        env: "dev",
        fetch: fetchImpl,
      })
      await notifier.notify({ level: "FATAL", event: "noop" })
      assert.equal(calls.length, 0)
    }
  )
})
