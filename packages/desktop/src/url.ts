const PORT_BASE = 20_000
const PORT_SPAN = 1_000

export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase()
  return (
    host === "127.0.0.1" ||
    host === "localhost" ||
    host === "::1" ||
    host === "[::1]"
  )
}

function withViewOnly(url: URL, viewOnly: boolean): string {
  if (viewOnly) url.searchParams.set("view_only", "true")
  else url.searchParams.delete("view_only")
  return url.toString()
}

export function toBrowserVncUrl(input: {
  storedUrl: string | null
  desktopId: string
  origin: string
  viewOnly: boolean
  socketOrigin?: string
}): string | null {
  if (!input.storedUrl) return null

  let parsed: URL
  try {
    parsed = new URL(input.storedUrl)
  } catch {
    return input.storedUrl
  }

  const port = parsed.port ? Number(parsed.port) : NaN
  const loopbackDesktop =
    (parsed.protocol === "http:" || parsed.protocol === "https:") &&
    isLoopbackHost(parsed.hostname) &&
    port >= PORT_BASE &&
    port < PORT_BASE + PORT_SPAN

  if (!loopbackDesktop) return withViewOnly(parsed, input.viewOnly)

  const page = new URL(
    `/api/desktop/vnc/${encodeURIComponent(input.desktopId)}/vnc.html`,
    input.origin
  )
  page.searchParams.set("autoconnect", "true")
  page.searchParams.set("resize", "scale")
  const socket = browserSocketOrigin(input.socketOrigin, page)
  const crossSocket = socket !== null && socket.host !== page.host
  page.searchParams.set(
    "path",
    crossSocket
      ? `api/desktop/vnc/${input.desktopId}/websockify`
      : `/api/desktop/vnc/${input.desktopId}/websockify`
  )
  if (crossSocket && socket) {
    page.searchParams.set("host", socket.hostname)
    if (socket.port) page.searchParams.set("port", socket.port)
  }
  if (page.protocol === "https:") page.searchParams.set("encrypt", "1")
  if (input.viewOnly) page.searchParams.set("view_only", "true")
  return page.toString()
}

// A loopback realtime origin is only reachable from the machine running it.
// When the page itself is public, the browser reaches realtime through the
// page's own origin, so a loopback socket origin must not become the host
// noVNC dials. Local development keeps its separate realtime port.
function browserSocketOrigin(
  socketOrigin: string | undefined,
  page: URL
): URL | null {
  if (!socketOrigin) return null
  const socket = new URL(socketOrigin)
  if (isLoopbackHost(socket.hostname) && !isLoopbackHost(page.hostname)) {
    return null
  }
  return socket
}

export function safeVncAssetPath(raw: string | undefined): string | null {
  if (!raw) return null
  let decoded: string
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    return null
  }
  const asset = decoded.replace(/^\/+/, "")
  if (
    asset.includes("..") ||
    asset.includes("\\") ||
    asset.includes("\0") ||
    asset === "websockify"
  ) {
    return null
  }
  if (!/^(vnc\.html|favicon\.ico|app\/.+|core\/.+|vendor\/.+)$/.test(asset)) {
    return null
  }
  return asset
}

export function parseVncHttpPath(
  pathname: string
): { desktopId: string; asset: string } | null {
  const match = pathname.match(/^\/api\/desktop\/vnc\/([A-Za-z0-9_-]+)\/(.+)$/)
  if (!match?.[1] || !match[2]) return null
  const asset = safeVncAssetPath(match[2])
  if (!asset) return null
  return { desktopId: match[1], asset }
}
