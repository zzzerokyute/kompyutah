export function configuredDesktopTemplateId(
  env: Record<string, string | undefined> = process.env
): string {
  const runtime = env.DESKTOP_RUNTIME?.trim() || "microsandbox"
  if (runtime === "e2b") {
    return env.E2B_DESKTOP_TEMPLATE?.trim() || "base"
  }
  return env.MICROSANDBOX_DESKTOP_IMAGE?.trim() || "kompyutah-desktop:local"
}
