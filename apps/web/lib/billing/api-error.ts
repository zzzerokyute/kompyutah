/** The message from an Eden error body, or `fallback`. */
export function readApiError(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "value" in error) {
    const value = error.value
    if (
      value &&
      typeof value === "object" &&
      "message" in value &&
      typeof value.message === "string"
    ) {
      return value.message
    }
  }
  return fallback
}
