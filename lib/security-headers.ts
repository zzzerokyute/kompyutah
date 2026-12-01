export type ResponseHeader = {
  key: string
  value: string
}

export const PRIVATE_PATH_PREFIXES = [
  "/desktop",
  "/settings",
  "/organization",
  "/auth",
  "/api",
  "/mcp",
] as const

type EnvSource = {
  NEXT_PUBLIC_APP_URL?: string
  BETTER_AUTH_URL?: string
}

export function readSiteOrigin(env: EnvSource): string {
  const raw = env.NEXT_PUBLIC_APP_URL || env.BETTER_AUTH_URL
  if (!raw) {
    throw new Error("Set NEXT_PUBLIC_APP_URL or BETTER_AUTH_URL")
  }

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error("Site URL must be an absolute http(s) URL")
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Site URL must use http or https")
  }

  return url.origin
}

export function contentSecurityPolicy(options: {
  dev: boolean
  httpsSite: boolean
  origin: string
}): string {
  const scriptSrc = options.dev
    ? "'self' 'unsafe-inline' 'unsafe-eval'"
    : "'self' 'unsafe-inline'"
  const connectSrc = options.dev
    ? `'self' ${options.origin} ws: wss: http://localhost:* http://127.0.0.1:*`
    : `'self' ${options.origin}`
  const frameSrc = options.dev
    ? "'self' https: http://localhost:* http://127.0.0.1:*"
    : "'self' https:"

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src ${connectSrc}`,
    `frame-src ${frameSrc}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    options.httpsSite ? "upgrade-insecure-requests" : "",
  ]

  return directives.filter(Boolean).join("; ")
}

export function securityHeaders(
  env: EnvSource,
  nodeEnv: string | undefined
): ResponseHeader[] {
  const origin = readSiteOrigin(env)
  const httpsSite = origin.startsWith("https://")
  const dev = nodeEnv !== "production"
  const headers: ResponseHeader[] = [
    {
      key: "Content-Security-Policy",
      value: contentSecurityPolicy({ dev, httpsSite, origin }),
    },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    {
      key: "Permissions-Policy",
      value:
        "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
    },
  ]

  if (httpsSite) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    })
  }

  return headers
}
