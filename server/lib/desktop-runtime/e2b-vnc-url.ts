export function buildSandboxPortUrl(
  sandboxId: string,
  port: number,
  override: string
): string {
  const url = new URL(override)
  const host =
    url.hostname === "127.0.0.1"
      ? "localhost"
      : /^\d{1,3}(\.\d{1,3}){3}$/.test(url.hostname)
        ? `${url.hostname}.sslip.io`
        : url.hostname
  const prefix = `${port}-${sandboxId}.`
  url.hostname = host.startsWith(prefix) ? host : `${prefix}${host}`
  return url.toString().replace(/\/$/, "")
}

export function e2bVncUrl(
  sandboxId: string,
  domain: string | undefined,
  override: string,
  options?: { viewOnly?: boolean }
): string | null {
  const viewOnlyQuery = options?.viewOnly ? "&view_only=true" : ""
  const trimmedOverride = override.trim().replace(/\/$/, "")
  if (trimmedOverride) {
    try {
      const base = buildSandboxPortUrl(sandboxId, 6080, trimmedOverride)
      return `${base}/vnc.html?autoconnect=true&resize=scale${viewOnlyQuery}`
    } catch {
      return `${trimmedOverride}/vnc.html?autoconnect=true&resize=scale${viewOnlyQuery}`
    }
  }
  if (domain) {
    return `https://6080-${sandboxId}.${domain}/vnc.html?autoconnect=true&resize=scale${viewOnlyQuery}`
  }
  return null
}
