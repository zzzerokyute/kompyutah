import "server-only"

import {
  bootObservability,
  createAuthSpikeTracker,
  type DiscordAlert,
} from "@kompyutah/observability"
import { onBillingFailure } from "@kompyutah/billing"

const { logger, notifier } = bootObservability("web")
const authSpikes = createAuthSpikeTracker()

onBillingFailure((detail) => {
  logger.error("billing sync failed", { detail })
  void notifier.notify({
    level: "ERROR",
    event: "billing.sync",
    summary: detail,
    fingerprint: "billing.sync",
  })
})

export function webLogger() {
  return logger
}

export function alert(alert: DiscordAlert): void {
  void notifier.notify(alert)
}

export function noteAuthStatus(status: number, path?: string): void {
  if (status !== 401 && status !== 403) return
  logger.warn("auth rejected", { status, path })
  if (authSpikes.note(status, path)) {
    alert({
      level: "WARNING",
      event: "auth.spike",
      channel: "security",
      summary: "Repeated 401/403 responses on protected API routes",
      fingerprint: "auth.spike",
    })
  }
}

export function noteApiFailure(input: {
  status: number
  path?: string
  summary: string
  requestId?: string
}): void {
  if (input.status < 500) return
  logger.error("api failure", input)
  alert({
    level: "ERROR",
    event: "api.5xx",
    summary: input.summary,
    requestId: input.requestId,
    fingerprint: `api.5xx:${input.path ?? "unknown"}`,
  })
}

export function noteDesktopProvisionFailure(input: {
  desktopId?: string
  summary: string
}): void {
  logger.error("desktop provisioning failed", input)
  alert({
    level: "ERROR",
    event: "desktop.provision",
    summary: input.summary,
    desktopId: input.desktopId,
    fingerprint: `desktop.provision:${input.desktopId ?? "unknown"}`,
  })
}

export function noteBillingFailure(summary: string, paymentId?: string): void {
  logger.error("billing failure", { summary, paymentId })
  alert({
    level: "ERROR",
    event: "billing.sync",
    summary,
    paymentId,
    fingerprint: "billing.sync",
  })
}
