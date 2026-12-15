const TRANSIENT_CODES = new Set([
  "EAI_AGAIN",
  "ENOTFOUND",
  "ECONNREFUSED",
  "ECONNRESET",
  "ECONNABORTED",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EPIPE",
  "EAI_NONAME",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
  "UND_ERR_CONNECT",
])

const TRANSIENT_NAMES = new Set(["AbortError", "TimeoutError"])

export const SECRETS_RETRY_BUDGET_MS = 180_000
export const SECRETS_RETRY_BASE_MS = 500
export const SECRETS_RETRY_CAP_MS = 15_000

export function secretsRetryBudgetMs(
  env: NodeJS.ProcessEnv = process.env
): number {
  const raw = env.SECRETS_RETRY_BUDGET_MS
  if (raw === undefined || raw.trim() === "") return SECRETS_RETRY_BUDGET_MS
  if (!/^\d+$/.test(raw.trim())) return SECRETS_RETRY_BUDGET_MS
  const value = Number(raw)
  if (value > SECRETS_RETRY_BUDGET_MS) return SECRETS_RETRY_BUDGET_MS
  return value
}

export function secretsRetryWaitMs(
  failedAttempts: number,
  random: number
): number {
  const exponent = Math.max(0, failedAttempts - 1)
  const capped = Math.min(
    SECRETS_RETRY_CAP_MS,
    SECRETS_RETRY_BASE_MS * 2 ** exponent
  )
  const unit = Math.min(1, Math.max(0, random))
  return Math.round(capped * (0.5 + unit * 0.5))
}

export function secretsErrorStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("status" in error)) {
    return undefined
  }
  const status = (error as { status?: unknown }).status
  return typeof status === "number" ? status : undefined
}

export function secretsErrorCode(error: unknown): string | undefined {
  const seen = new Set<unknown>()
  let current: unknown = error
  while (
    typeof current === "object" &&
    current !== null &&
    !seen.has(current)
  ) {
    seen.add(current)
    const code = (current as { code?: unknown }).code
    if (typeof code === "string" && code !== "") return code
    const name = (current as { name?: unknown }).name
    if (typeof name === "string" && TRANSIENT_NAMES.has(name)) return name
    current = (current as { cause?: unknown }).cause
  }
  return undefined
}

export function isTransientSecretsError(error: unknown): boolean {
  const status = secretsErrorStatus(error)
  if (status !== undefined) return status >= 500 && status <= 599
  const seen = new Set<unknown>()
  let current: unknown = error
  while (
    typeof current === "object" &&
    current !== null &&
    !seen.has(current)
  ) {
    seen.add(current)
    const code = (current as { code?: unknown }).code
    if (typeof code === "string" && TRANSIENT_CODES.has(code)) return true
    const name = (current as { name?: unknown }).name
    if (typeof name === "string" && TRANSIENT_NAMES.has(name)) return true
    if (current instanceof TypeError && /fetch failed/i.test(current.message)) {
      return true
    }
    current = (current as { cause?: unknown }).cause
  }
  return false
}
