export const SECURITY_CONTACT = "mailto:security@kompyutah.com"

export const SECURITY_POLICY_URL =
  "https://github.com/zzzerokyute/kompyutah/blob/main/SECURITY.md"

/**
 * RFC 9116 asks for an Expires value less than a year ahead.
 * The test in security-txt.test.ts fails once this date is inside 30 days.
 */
export const SECURITY_TXT_EXPIRES = "2027-12-01T00:00:00.000Z"

export function securityTxtExpiresAt(now = Date.now()): {
  expiresMs: number
  remainingMs: number
} {
  const expiresMs = Date.parse(SECURITY_TXT_EXPIRES)
  return { expiresMs, remainingMs: expiresMs - now }
}

export function renderSecurityTxt(origin: string): string {
  const canonical = new URL("/.well-known/security.txt", origin).toString()
  return [
    `Contact: ${SECURITY_CONTACT}`,
    `Expires: ${SECURITY_TXT_EXPIRES}`,
    `Policy: ${SECURITY_POLICY_URL}`,
    "Preferred-Languages: en",
    `Canonical: ${canonical}`,
    "",
  ].join("\n")
}

export function securityTxtResponse(origin: string): Response {
  return new Response(renderSecurityTxt(origin), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  })
}
