const KEY = "kompyutah.billing.portal-return"

export function markPortalReturn(): void {
  try {
    sessionStorage.setItem(KEY, "1")
  } catch {
    // Private mode can block storage. Focus and visibility still refresh.
  }
}

export function consumePortalReturn(): boolean {
  try {
    const marked = sessionStorage.getItem(KEY) === "1"
    if (marked) sessionStorage.removeItem(KEY)
    return marked
  } catch {
    return false
  }
}
