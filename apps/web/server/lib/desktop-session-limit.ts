// Development only: a cookie that shortens the plan's desktop session limit, so the
// scheduler's enforcement can be proven in minutes instead of 30 or 60. It can only
// shorten the limit (desktopSessionLimitSeconds takes the minimum), and it is ignored
// unless NODE_ENV is "development".
export const DEV_SESSION_LIMIT_COOKIE = "kompyutah-dev-session-limit"
const DEV_SESSION_LIMIT_MIN_SECONDS = 30

export function devSessionLimitSeconds(
  cookieHeader: string | null | undefined,
  nodeEnv: string | undefined
): number | null {
  if (nodeEnv !== "development" || !cookieHeader) return null
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=")
    if (name !== DEV_SESSION_LIMIT_COOKIE) continue
    const raw = rest.join("=").trim()
    if (!/^\d+$/.test(raw)) return null
    const seconds = Number(raw)
    return seconds >= DEV_SESSION_LIMIT_MIN_SECONDS ? seconds : null
  }
  return null
}
