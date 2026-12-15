export function magicLinkConfirmUrl(verifyUrl: string): string {
  const parsed = new URL(verifyUrl)
  const confirm = new URL("/auth/magic-link/confirm", parsed.origin)
  const token = parsed.searchParams.get("token")
  const callbackURL = parsed.searchParams.get("callbackURL")
  if (token) confirm.searchParams.set("token", token)
  if (callbackURL) confirm.searchParams.set("callbackURL", callbackURL)
  return confirm.toString()
}
