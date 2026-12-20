/**
 * A checkout this tab started and has not yet seen land. Kept in
 * sessionStorage so the billing page can poll after the card redirect or a
 * reload. It never grants anything: the page only polls the summary route.
 */
export type PendingCheckout = {
  scope: string
  rail: "card" | "komp"
  endsAtBefore: string | null
  startedAt: number
  txHash?: `0x${string}`
  chainId?: number
}

const KEY = "kompyutah.billing.pending"
export const PENDING_MAX_MS = 30 * 60 * 1000

/**
 * A plan end as an ISO string. Eden turns ISO strings in API responses into
 * Date objects, so two answers with the same end are never `===`.
 */
export function planEnd(
  value: string | Date | null | undefined
): string | null {
  if (value === null || value === undefined) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** Whether the plan end moved since the checkout started: the payment landed. */
export function planEndMoved(
  endsAt: string | Date | null | undefined,
  endsAtBefore: string | null
): boolean {
  const now = planEnd(endsAt)
  return now !== null && now !== planEnd(endsAtBefore)
}

export function readPending(scope: string): PendingCheckout | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written by savePending in this tab
    const pending = JSON.parse(raw) as PendingCheckout
    return pending.scope === scope ? pending : null
  } catch {
    return null
  }
}

export function savePending(pending: PendingCheckout): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(pending))
  } catch {
    // Private mode can block storage. The page then shows no waiting state.
  }
}

export function clearPending(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Same as above.
  }
}
