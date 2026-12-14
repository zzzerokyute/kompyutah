export function realtimePublicOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_REALTIME_URL?.trim()
  if (!raw) return "http://localhost:3001"
  return new URL(raw).origin
}

export function realtimeListenPort(origin = realtimePublicOrigin()): number {
  const url = new URL(origin)
  if (url.port) return Number(url.port)
  return url.protocol === "https:" ? 443 : 80
}
