import { resolveAppEnv, resolveDedupeWindowMs } from "./env"
import type { Logger } from "./logger"
import { redactRecord, redactString } from "./redact"

export type DiscordLevel = "IMPORTANT" | "WARNING" | "ERROR" | "FATAL"

export type DiscordAlert = {
  level: DiscordLevel
  event: string
  summary?: string
  fingerprint?: string
  channel?: "ops" | "security"
  paymentId?: string
  requestId?: string
  desktopId?: string
  txHash?: string
}

export type DiscordNotifier = {
  notify: (alert: DiscordAlert) => Promise<void>
}

export type CreateDiscordNotifierOptions = {
  service: string
  env?: string
  logger?: Pick<Logger, "warn">
  fetch?: typeof fetch
  now?: () => number
  dedupeWindowMs?: number
  maxFingerprints?: number
}

type Destination = {
  url: string
  pingRoleIds: string[]
}

type DedupeEntry = {
  lastSentAt: number
  suppressedCount: number
}

const COLORS: Record<DiscordLevel, number> = {
  IMPORTANT: 0x22c55e,
  WARNING: 0xeab308,
  ERROR: 0xf97316,
  FATAL: 0xef4444,
}

function webhook(name: string, env: NodeJS.ProcessEnv): string | undefined {
  const value = env[name]?.trim()
  return value ? value : undefined
}

function ping(name: string, env: NodeJS.ProcessEnv): string | undefined {
  const value = env[name]?.trim()
  return value ? value : undefined
}

function destinationsFor(
  alert: DiscordAlert,
  env: NodeJS.ProcessEnv
): Destination[] {
  const ops = webhook("DISCORD_WEBHOOK_OPS", env)
  const dev = webhook("DISCORD_WEBHOOK_DEV", env)
  const security = webhook("DISCORD_WEBHOOK_SECURITY", env)
  const pingDev = ping("DISCORD_PING_DEV_ROLE_ID", env)
  const pingOps = ping("DISCORD_PING_OPS_ROLE_ID", env)

  if (alert.level === "IMPORTANT") {
    return ops ? [{ url: ops, pingRoleIds: [] }] : []
  }
  if (alert.level === "WARNING") {
    const url = alert.channel === "security" ? (security ?? ops) : ops
    return url ? [{ url, pingRoleIds: [] }] : []
  }
  if (alert.level === "ERROR") {
    return dev ? [{ url: dev, pingRoleIds: pingDev ? [pingDev] : [] }] : []
  }
  const fatal: Destination[] = []
  if (ops) {
    fatal.push({
      url: ops,
      pingRoleIds: [pingOps, pingDev].filter((id): id is string => Boolean(id)),
    })
  }
  if (security) {
    fatal.push({
      url: security,
      pingRoleIds: [pingOps, pingDev].filter((id): id is string => Boolean(id)),
    })
  }
  return fatal
}

function field(name: string, value: string | undefined) {
  if (!value) return undefined
  return { name, value: redactString(value).slice(0, 1024), inline: true }
}

export function buildDiscordPayload(input: {
  service: string
  env: string
  alert: DiscordAlert
  suppressedCount: number
  pingRoleIds: string[]
}): Record<string, unknown> {
  const fields = [
    field("env", input.env),
    field("service", input.service),
    field("level", input.alert.level),
    field("event", input.alert.event),
    field("paymentId", input.alert.paymentId),
    field("requestId", input.alert.requestId),
    field("desktopId", input.alert.desktopId),
    field("txHash", input.alert.txHash),
    input.suppressedCount > 0
      ? field("suppressedCount", String(input.suppressedCount))
      : undefined,
  ].filter((entry) => entry !== undefined)

  const summary = input.alert.summary
    ? redactString(input.alert.summary).slice(0, 500)
    : undefined

  const payload = redactRecord({
    content:
      input.pingRoleIds.length > 0
        ? input.pingRoleIds.map((id) => `<@&${id}>`).join(" ")
        : undefined,
    embeds: [
      {
        title: `${input.alert.level}: ${redactString(input.alert.event)}`.slice(
          0,
          256
        ),
        color: COLORS[input.alert.level],
        description: summary,
        fields,
      },
    ],
  })
  if (payload.content === undefined) delete payload.content
  return payload
}

function prune(map: Map<string, DedupeEntry>, max: number): void {
  while (map.size > max) {
    const oldest = map.keys().next().value
    if (oldest === undefined) break
    map.delete(oldest)
  }
}

export function createDiscordNotifier(
  options: CreateDiscordNotifierOptions
): DiscordNotifier {
  const service = options.service
  const envName = resolveAppEnv(options.env)
  const doFetch = options.fetch ?? fetch
  const now = options.now ?? Date.now
  const windowMs = options.dedupeWindowMs ?? resolveDedupeWindowMs()
  const maxFingerprints = options.maxFingerprints ?? 1000
  const seen = new Map<string, DedupeEntry>()

  async function post(
    url: string,
    body: Record<string, unknown>
  ): Promise<void> {
    try {
      const response = await doFetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(2500),
      })
      if (!response.ok) {
        options.logger?.warn("discord webhook rejected", {
          status: response.status,
        })
      }
    } catch (error) {
      options.logger?.warn("discord webhook failed", {
        detail: error instanceof Error ? error.message : "fetch failed",
      })
    }
  }

  return {
    async notify(alert: DiscordAlert): Promise<void> {
      try {
        const destinations = destinationsFor(alert, process.env)
        if (destinations.length === 0) return

        const fingerprint = alert.fingerprint ?? `${alert.level}:${alert.event}`
        const current = now()
        const previous = seen.get(fingerprint)
        if (previous && current - previous.lastSentAt < windowMs) {
          previous.suppressedCount += 1
          seen.delete(fingerprint)
          seen.set(fingerprint, previous)
          return
        }

        const suppressedCount = previous?.suppressedCount ?? 0
        seen.delete(fingerprint)
        seen.set(fingerprint, { lastSentAt: current, suppressedCount: 0 })
        prune(seen, maxFingerprints)

        await Promise.all(
          destinations.map((destination) =>
            post(
              destination.url,
              buildDiscordPayload({
                service,
                env: envName,
                alert,
                suppressedCount,
                pingRoleIds: destination.pingRoleIds,
              })
            )
          )
        )
      } catch (error) {
        options.logger?.warn("discord notify failed", {
          detail: error instanceof Error ? error.message : "notify failed",
        })
      }
    },
  }
}
