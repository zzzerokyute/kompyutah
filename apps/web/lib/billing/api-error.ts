export const PORTAL_OPEN_FAILED =
  "We couldn't open the billing portal right now. Please try again in a minute or contact contact@kompyutah.com."

export const CHECKOUT_UNAVAILABLE =
  "Checkout is unavailable right now. Try again in a minute."

function looksLikeMarkup(text: string): boolean {
  const trimmed = text.trim()
  return (
    trimmed.startsWith("<") ||
    /<!DOCTYPE/i.test(trimmed) ||
    /Unexpected token/i.test(trimmed)
  )
}

function jsonMessage(value: unknown): string | null {
  if (!value || typeof value !== "object" || !("message" in value)) return null
  const message = value.message
  if (
    typeof message !== "string" ||
    message === "" ||
    looksLikeMarkup(message)
  ) {
    return null
  }
  return message
}

/** The message from an Eden error body, or `fallback`. Never returns HTML. */
export function readApiError(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "value" in error) {
    const value = error.value
    if (typeof value === "string") return fallback
    const message = jsonMessage(value)
    if (message) return message
  }
  return fallback
}

/** Turn any billing API failure into a safe Error for the UI. */
export function billingUiError(error: unknown, fallback: string): Error {
  if (error && typeof error === "object" && "value" in error) {
    return new Error(readApiError(error, fallback))
  }
  if (
    error instanceof Error &&
    error.message !== "" &&
    !looksLikeMarkup(error.message)
  ) {
    return error
  }
  return new Error(fallback)
}
