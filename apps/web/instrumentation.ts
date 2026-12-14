export async function register() {
  if (process.env.NEXT_RUNTIME === "edge") return
  const { loadProcessSecrets } = await import("@kompyutah/secrets")
  await loadProcessSecrets()
}
