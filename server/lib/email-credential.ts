const EMAIL_CREDENTIAL_PATHS = new Set([
  "/api/auth/sign-in/email",
  "/api/auth/sign-up/email",
  "/api/auth/request-password-reset",
  "/api/auth/reset-password",
  "/api/auth/verify-password",
  "/api/auth/change-password",
  "/api/auth/change-email",
  "/api/auth/send-verification-email",
  "/api/auth/verify-email",
])

export function isDisabledEmailCredentialRequest(url: string): boolean {
  const path = new URL(url).pathname.replace(/\/$/, "") || "/"
  if (EMAIL_CREDENTIAL_PATHS.has(path)) return true
  return path.startsWith("/api/auth/reset-password/")
}
