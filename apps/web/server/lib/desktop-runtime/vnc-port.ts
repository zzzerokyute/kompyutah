export function reportedVncPort(
  current: number | null,
  reported: number | undefined
): number | null {
  return typeof reported === "number" ? reported : current
}

export function vncUrlForPort(
  port: number | null,
  previousUrl: string | null,
  withPort: (port: number) => string | null,
  withoutPort: () => string | null
): string | null {
  if (typeof port === "number") return withPort(port) ?? previousUrl
  return withoutPort() ?? previousUrl
}
