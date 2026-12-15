export function currentOAuthQuery(): string {
  if (typeof window === "undefined") return ""
  const params = new URLSearchParams(window.location.search)
  if (!params.get("sig")) return ""
  return window.location.search.replace(/^\?/, "")
}

export function magicLinkCallbackURL(origin: string, fallback: string): string {
  const query = currentOAuthQuery()
  if (query === "") return fallback
  return `${origin.replace(/\/$/, "")}/api/auth/oauth2/authorize?${query}`
}
