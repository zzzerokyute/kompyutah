export type RealtimeVnc = "dial" | "fake"

export function parseRealtimeVnc(raw: string | undefined): RealtimeVnc {
  if (raw === undefined || raw.trim() === "") return "dial"
  const value = raw.trim()
  if (value === "dial" || value === "fake") return value
  throw new Error("REALTIME_VNC must be dial or fake")
}

export function readRealtimeVnc(
  env: NodeJS.ProcessEnv = process.env
): RealtimeVnc {
  return parseRealtimeVnc(env.REALTIME_VNC)
}
