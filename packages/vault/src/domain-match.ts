const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"])

function stripWww(host: string): string {
  return host.startsWith("www.") ? host.slice(4) : host
}

function defaultPort(protocol: string): string {
  return protocol === "http:" ? "80" : "443"
}

function splitHostPort(stored: string): { host: string; port: string | null } {
  const idx = stored.lastIndexOf(":")
  if (idx > 0 && /^\d{1,5}$/.test(stored.slice(idx + 1))) {
    return { host: stored.slice(0, idx), port: stored.slice(idx + 1) }
  }
  return { host: stored, port: null }
}

function assertHost(normalized: string, raw: string): void {
  if (!normalized || normalized.includes("*")) {
    throw new Error(`Invalid website hostname: ${raw}`)
  }
  const isLocal = LOCAL_HOSTS.has(normalized)
  const isIpv4 = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(normalized)
  const isDomain =
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(
      normalized
    )
  if (!isLocal && !isIpv4 && !isDomain) {
    throw new Error(`Invalid website hostname: ${raw}`)
  }
}

export function normalizeWebsiteHost(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new Error("Website hostname is required")
  }
  if (/[\s*]/.test(trimmed)) {
    throw new Error(`Invalid website hostname: ${trimmed}`)
  }

  let parsed: URL
  if (trimmed.includes("://")) {
    try {
      parsed = new URL(trimmed)
    } catch {
      throw new Error(`Invalid website URL: ${trimmed}`)
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error(`Unsupported website protocol: ${parsed.protocol}`)
    }
  } else {
    try {
      parsed = new URL(`https://${trimmed}`)
    } catch {
      throw new Error(`Invalid website hostname: ${trimmed}`)
    }
  }

  const normalized = parsed.hostname.toLowerCase().replace(/\.+$/, "")
  assertHost(normalized, trimmed)
  return parsed.port ? `${normalized}:${parsed.port}` : normalized
}

export function normalizeWebsiteList(rawList: readonly string[]): string[] {
  const unique = new Set<string>()
  for (const item of rawList) {
    unique.add(normalizeWebsiteHost(item))
  }
  return Array.from(unique)
}

export function matchesLoginWebsites(
  pageUrl: string,
  allowedWebsites: readonly string[]
): { ok: true; host: string } | { ok: false; reason: string } {
  let parsed: URL
  try {
    parsed = new URL(pageUrl.trim())
  } catch {
    return { ok: false, reason: "Active browser URL is invalid" }
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, "")
  const isLocal = LOCAL_HOSTS.has(host)
  if (
    parsed.protocol !== "https:" &&
    !(parsed.protocol === "http:" && isLocal)
  ) {
    return {
      ok: false,
      reason: `Refusing to fill login over insecure protocol (${parsed.protocol}) on ${host}`,
    }
  }

  const pagePort = parsed.port || defaultPort(parsed.protocol)
  const hostNoWww = stripWww(host)
  for (const rawAllowed of allowedWebsites) {
    let allowed: string
    try {
      allowed = normalizeWebsiteHost(rawAllowed)
    } catch {
      continue
    }
    const stored = splitHostPort(allowed)
    const hostMatches =
      host === stored.host || hostNoWww === stripWww(stored.host)
    if (!hostMatches) continue
    const allowedPort = stored.port ?? defaultPort(parsed.protocol)
    if (pagePort === allowedPort) {
      return { ok: true, host }
    }
  }

  return {
    ok: false,
    reason: `Active browser page (${host}) does not match any allowed website for this login`,
  }
}
