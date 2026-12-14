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
