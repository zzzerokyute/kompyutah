export type NatsConnectOptions =
  | { servers: string }
  | { servers: string; token: string }
  | { servers: string; user: string; pass: string }

const DEFAULT_SERVER = "nats://127.0.0.1:4222"

function percentDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    throw new Error("NATS_URL credentials are not valid percent-encoding")
  }
}

export function natsConnectOptions(
  raw: string | undefined = process.env.NATS_URL
): NatsConnectOptions {
  const trimmed = raw?.trim()
  const input = trimmed && trimmed.length > 0 ? trimmed : DEFAULT_SERVER
  let url: URL
  try {
    url = new URL(input)
  } catch {
    throw new Error("NATS_URL is not a valid URL")
  }
  if (url.protocol !== "nats:" || url.hostname.length === 0) {
    throw new Error("NATS_URL is not a valid URL")
  }
  const servers = `${url.protocol}//${url.host}`
  const user = percentDecode(url.username)
  const pass = percentDecode(url.password)
  if (user.length > 0 && pass.length > 0) return { servers, user, pass }
  if (user.length > 0) return { servers, token: user }
  return { servers }
}
