const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"])

function stripWww(host: string): string {
  return host.startsWith("www.") ? host.slice(4) : host
}

export function normalizeWebsiteHost(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new Error("Website hostname is required")
  }
  if (/[\s*]/.test(trimmed)) {
    throw new Error(`Invalid website hostname: ${trimmed}`)
  }

  let hostname: string
  if (trimmed.includes("://")) {
    let parsed: URL
    try {
      parsed = new URL(trimmed)
    } catch {
      throw new Error(`Invalid website URL: ${trimmed}`)
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error(`Unsupported website protocol: ${parsed.protocol}`)
    }
    hostname = parsed.hostname
  } else {
    let parsed: URL
    try {
      parsed = new URL(`https://${trimmed}`)
    } catch {
      throw new Error(`Invalid website hostname: ${trimmed}`)
    }
    hostname = parsed.hostname
  }

  const normalized = hostname.toLowerCase().replace(/\.+$/, "")
  if (!normalized || normalized.includes("*")) {
    throw new Error(`Invalid website hostname: ${trimmed}`)
  }
  const isLocal = LOCAL_HOSTS.has(normalized)
  const isIpv4 = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(normalized)
  const isDomain =
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(
      normalized
    )
  if (!isLocal && !isIpv4 && !isDomain) {
    throw new Error(`Invalid website hostname: ${trimmed}`)
  }
  return normalized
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

  const hostNoWww = stripWww(host)
  for (const rawAllowed of allowedWebsites) {
    let allowed: string
    try {
      allowed = normalizeWebsiteHost(rawAllowed)
    } catch {
      continue
    }
    if (host === allowed || hostNoWww === stripWww(allowed)) {
      return { ok: true, host }
    }
  }

  return {
    ok: false,
    reason: `Active browser page (${host}) does not match any allowed website for this login`,
  }
}
