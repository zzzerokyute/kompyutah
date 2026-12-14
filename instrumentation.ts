export async function register() {
  if (process.env.NEXT_RUNTIME === "edge") return
  const { loadProcessSecrets } = await import("./server/load-process-secrets")
  await loadProcessSecrets()
}
