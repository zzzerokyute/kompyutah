import "server-only"

import { env } from "@/server/env"
import { reconcileDesktops } from "@/server/routes/desktop/service"

const globalMaintenance = globalThis as typeof globalThis & {
  __kompyutahDesktopMaintenance?: boolean
}

export function startDesktopMaintenance(): void {
  if (globalMaintenance.__kompyutahDesktopMaintenance) return
  globalMaintenance.__kompyutahDesktopMaintenance = true

  const tick = () => {
    void reconcileDesktops().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "unknown"
      console.error(`[desktop] reconcile failed: ${message}`)
    })
  }

  tick()
  if (env.DESKTOP_RECONCILE_MS > 0) {
    setInterval(tick, env.DESKTOP_RECONCILE_MS)
  }
}
