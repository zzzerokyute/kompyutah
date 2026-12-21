import type { DiscordNotifier } from "./discord"
import type { Logger } from "./logger"

export type ProcessGuardOptions = {
  logger: Logger
  notifier: DiscordNotifier
  service: string
}

let installed = false

export function installProcessGuards(options: ProcessGuardOptions): void {
  if (installed) return
  installed = true

  process.on("uncaughtException", (error) => {
    options.logger.error("uncaughtException", { error })
    void options.notifier.notify({
      level: "FATAL",
      event: "process.uncaughtException",
      summary: error instanceof Error ? error.message : "uncaughtException",
      fingerprint: `${options.service}:uncaughtException`,
    })
  })

  process.on("unhandledRejection", (reason) => {
    const summary =
      reason instanceof Error ? reason.message : "unhandledRejection"
    options.logger.error("unhandledRejection", { error: reason })
    void options.notifier.notify({
      level: "ERROR",
      event: "process.unhandledRejection",
      summary,
      fingerprint: `${options.service}:unhandledRejection`,
    })
  })
}

export function resetProcessGuardsForTests(): void {
  installed = false
}
