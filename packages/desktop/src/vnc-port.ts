const PORT_BASE = 20_000
const PORT_SPAN = 1_000

export function microsandboxVncPort(name: string): number {
  let hash = 0
  for (const char of name) {
    hash = (hash * 33 + char.charCodeAt(0)) >>> 0
  }
  return PORT_BASE + (hash % PORT_SPAN)
}

// cloudflared already owns this wildcard listener on the production host.
export function isDesktopVncPort(port: number): boolean {
  return (
    Number.isInteger(port) &&
    port >= PORT_BASE &&
    port < PORT_BASE + PORT_SPAN &&
    port !== 20241
  )
}
