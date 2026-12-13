export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startDesktopMaintenance } =
      await import("./server/lib/desktop-maintenance")
    startDesktopMaintenance()
  }
}
