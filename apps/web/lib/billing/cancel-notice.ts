export type CancelNoticePlan = {
  cancelAtNextBillingDate?: boolean
  cancelEndsAt?: string | Date | null
  endsAt?: string | Date | null
}

function formatCancelDate(value: string | Date): string | null {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    date
  )
}

/** Copy shown when a live card plan will not renew. */
export function cancelNotice(
  current: CancelNoticePlan | null | undefined
): string | null {
  if (!current?.cancelAtNextBillingDate) return null
  const when = current.cancelEndsAt ?? current.endsAt
  if (when === null || when === undefined) return null
  const date = formatCancelDate(when)
  if (!date) return null
  return `Cancels on ${date}. It won't renew.`
}

/** Checkout-closed copy for a live card plan. */
export function checkoutClosedCardCopy(
  current: CancelNoticePlan | null | undefined,
  until: string | null
): string {
  if (current?.cancelAtNextBillingDate) {
    const when = current.cancelEndsAt ?? current.endsAt
    const date = (when ? formatCancelDate(when) : null) ?? until
    if (date) {
      return `Access lasts until ${date}. Checkout reopens after that.`
    }
    return "Access lasts until the end of the period you already paid for. Checkout reopens after that."
  }
  return `Checkout stays closed while this card plan is active${until ? ` through ${until}` : ""}. Cancel from billing settings. Access lasts until the end of the period you already paid for. To pay with $KOMP, cancel the card subscription and wait until card access ends.`
}

/** True when the billing page should bypass the entitlements cache. */
export function billingSummaryNeedsFresh(input: {
  polling: boolean
  returnedFromPortal: boolean
  search: string
}): boolean {
  if (input.polling || input.returnedFromPortal) return true
  const query = input.search.startsWith("?")
    ? input.search.slice(1)
    : input.search
  return query !== ""
}
