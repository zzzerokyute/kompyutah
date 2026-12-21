const REDACTED = "[REDACTED]"

const SENSITIVE_KEYS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "token",
  "secret",
  "password",
  "passwd",
  "privatekey",
  "private_key",
  "apikey",
  "api_key",
  "access_token",
  "refresh_token",
  "email",
  "user_email",
  "phone",
  "address",
])

const BEARER = /\bBearer\s+\S+/gi
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
const ETH_ADDRESS = /\b0x[a-fA-F0-9]{40}\b/g

function normalizeKey(key: string): string {
  return key.trim().toLowerCase().replace(/-/g, "_")
}

export function isSensitiveKey(key: string): boolean {
  const normalized = normalizeKey(key)
  if (
    SENSITIVE_KEYS.has(normalized) ||
    SENSITIVE_KEYS.has(key.trim().toLowerCase())
  ) {
    return true
  }
  return (
    normalized.endsWith("_token") ||
    normalized.endsWith("_secret") ||
    normalized.endsWith("_password")
  )
}

export function redactString(value: string): string {
  return value
    .replace(BEARER, REDACTED)
    .replace(EMAIL, REDACTED)
    .replace(ETH_ADDRESS, REDACTED)
}

function serializeError(
  error: Error,
  seen: WeakSet<object>
): Record<string, unknown> {
  return {
    name: redactString(error.name),
    message: redactString(error.message),
    stack: error.stack ? redactString(error.stack) : undefined,
    cause:
      error.cause === undefined ? undefined : redactValue(error.cause, seen),
  }
}

export function redactValue(
  value: unknown,
  seen = new WeakSet<object>()
): unknown {
  if (typeof value === "string") return redactString(value)
  if (typeof value !== "object" || value === null) return value
  if (seen.has(value)) return "[Circular]"
  seen.add(value)

  if (value instanceof Error) return serializeError(value, seen)
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value))
    return value.map((entry) => redactValue(entry, seen))

  const output: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value)) {
    output[key] = isSensitiveKey(key) ? REDACTED : redactValue(entry, seen)
  }
  return output
}

export function redactRecord(
  value: Record<string, unknown>
): Record<string, unknown> {
  const redacted = redactValue(value)
  if (
    typeof redacted === "object" &&
    redacted !== null &&
    !Array.isArray(redacted)
  ) {
    return redacted as Record<string, unknown>
  }
  return { value: redacted }
}

export { REDACTED }
