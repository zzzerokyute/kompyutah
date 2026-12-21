export type AppEnvName = "nightly" | "prod" | "dev"

export function resolveAppEnv(
  explicit?: string,
  env: NodeJS.ProcessEnv = process.env
): AppEnvName {
  const raw = (explicit ?? env.APP_ENV ?? env.KOMPYUTAH_DEPLOYMENT ?? "")
    .trim()
    .toLowerCase()
  if (raw === "nightly" || raw === "prod" || raw === "production") {
    return raw === "nightly" ? "nightly" : "prod"
  }
  if (raw === "dev" || raw === "development") return "dev"
  if ((env.NODE_ENV ?? "").trim().toLowerCase() === "production") return "prod"
  return "dev"
}

export function resolveLogLevel(env: NodeJS.ProcessEnv = process.env): string {
  const raw = (env.LOG_LEVEL ?? "info").trim().toLowerCase()
  return raw.length > 0 ? raw : "info"
}

export function resolveDedupeWindowMs(
  env: NodeJS.ProcessEnv = process.env
): number {
  const fallback = 300_000
  const max = 600_000
  const raw = env.DISCORD_DEDUPE_WINDOW_MS?.trim()
  if (!raw) return fallback
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0) return fallback
  return Math.min(Math.floor(value), max)
}
