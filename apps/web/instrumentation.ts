export async function register() {
  if (process.env.NEXT_RUNTIME === "edge") return
  try {
    const { loadProcessSecrets } = await import("@kompyutah/secrets")
    await loadProcessSecrets()
    await import("@/server/lib/observe")
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "secrets load failed"
    console.error(JSON.stringify({ event: "secrets_load_failed", message }))
    process.exit(1)
  }
}
