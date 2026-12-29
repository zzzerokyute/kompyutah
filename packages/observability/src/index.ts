import { createDiscordNotifier } from "./discord"
import { createLogger } from "./logger"
import { installProcessGuards } from "./process"

export { createAuthSpikeTracker, type AuthSpikeTracker } from "./auth-spike"
export {
  createHostHeartbeatAlerter,
  createHostRequestAlerter,
  type HostHeartbeatAlert,
  type HostHeartbeatAlerter,
  type HostHeartbeatSnapshot,
  type HostRequestAlerter,
} from "./host-availability"
export { resolveAppEnv, resolveDedupeWindowMs, resolveLogLevel } from "./env"
export {
  buildDiscordPayload,
  createDiscordNotifier,
  type CreateDiscordNotifierOptions,
  type DiscordAlert,
  type DiscordLevel,
  type DiscordNotifier,
} from "./discord"
export {
  createLogger,
  resetLoggerFallbackWarnings,
  type CreateLoggerOptions,
  type Logger,
} from "./logger"
export {
  installProcessGuards,
  resetProcessGuardsForTests,
  type ProcessGuardOptions,
} from "./process"
export {
  isSensitiveKey,
  redactRecord,
  redactString,
  redactValue,
  REDACTED,
} from "./redact"

export function bootObservability(service: string): {
  logger: ReturnType<typeof createLogger>
  notifier: ReturnType<typeof createDiscordNotifier>
} {
  const logger = createLogger({ service })
  const notifier = createDiscordNotifier({ service, logger })
  installProcessGuards({ logger, notifier, service })
  return { logger, notifier }
}
