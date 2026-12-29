const MAX_ERROR_MESSAGE = 280

function usableErrorText(value: string): string | null {
  const text = value.trim()
  if (!text || text.length > MAX_ERROR_MESSAGE) return null
  if (text.startsWith("<") || /<\/?[a-z][\s\S]*>/i.test(text)) return null
  return text
}

/** Reads a short API error. HTML bodies and oversized text use the fallback. */
export function readErrorMessage(error: unknown, fallback: string): string {
  if (!error || typeof error !== "object") return fallback
  const err = error as { value?: unknown; message?: unknown }
  if (err.value && typeof err.value === "object") {
    const val = err.value as { message?: unknown; error?: unknown }
    if (typeof val.message === "string") {
      const message = usableErrorText(val.message)
      if (message) return message
    }
    if (typeof val.error === "string") {
      const nested = usableErrorText(val.error)
      if (nested) return nested
    }
  }
  if (typeof err.value === "string") {
    const value = usableErrorText(err.value)
    if (value) return value
  }
  if (typeof err.message === "string") {
    const message = usableErrorText(err.message)
    if (message) return message
  }
  return fallback
}

export function desktopStartDisabled(input: {
  busy: boolean
  status: string
}): boolean {
  return input.busy || input.status === "starting"
}

export function desktopStreamShouldConnect(input: {
  mounted: boolean
  desktopId: string | null | undefined
}): boolean {
  return input.mounted && Boolean(input.desktopId)
}

export type ConsoleEntitlementUsage = {
  mcpCallsToday: number
  snapshotCount: number
}

export function applySyncEntitlementUsage<T extends ConsoleEntitlementUsage>(
  current: T,
  payload: {
    entitlement?: { usage?: Partial<ConsoleEntitlementUsage> } | null
  } | null
): T {
  const usage = payload?.entitlement?.usage
  if (!usage) return current
  return {
    ...current,
    ...(typeof usage.mcpCallsToday === "number"
      ? { mcpCallsToday: usage.mcpCallsToday }
      : {}),
    ...(typeof usage.snapshotCount === "number"
      ? { snapshotCount: usage.snapshotCount }
      : {}),
  }
}

export function utcDayKey(now: Date): string {
  return now.toISOString().slice(0, 10)
}

export function shouldRefetchAfterUtcMidnight(input: {
  fetchedDay: string
  now: Date
}): boolean {
  return utcDayKey(input.now) !== input.fetchedDay
}

function withoutViewOnly(url: string): string {
  try {
    const parsed = new URL(url)
    parsed.searchParams.delete("view_only")
    return parsed.toString()
  } catch {
    return url
  }
}

/**
 * The iframe src to render. A same-origin noVNC page keeps its current src
 * when only `view_only` changed, so a takeover flips the setting in place
 * instead of reloading the page and reconnecting the stream.
 */
export function nextVncFrameSrc(input: {
  current: string | null
  next: string | null
  pageOrigin: string
}): string | null {
  const { current, next } = input
  if (!current || !next || current === next) return next
  if (withoutViewOnly(current) !== withoutViewOnly(next)) return next
  try {
    return new URL(next).origin === input.pageOrigin ? current : next
  } catch {
    return next
  }
}

type VncFrame = {
  contentDocument: Document | null
}

/**
 * Applies view-only to a loaded same-origin noVNC page through its own
 * settings checkbox, which runs noVNC's `updateViewOnly` handler.
 */
export function setVncFrameViewOnly(frame: VncFrame, viewOnly: boolean): void {
  const control = frame.contentDocument?.getElementById(
    "noVNC_setting_view_only"
  ) as HTMLInputElement | null
  if (!control || control.checked === viewOnly) return
  control.checked = viewOnly
  control.dispatchEvent(new Event("change"))
}
