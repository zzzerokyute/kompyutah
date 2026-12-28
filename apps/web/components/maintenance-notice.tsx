import { maintenanceNotice } from "@/lib/maintenance-notice"

export function MaintenanceNotice() {
  const text = maintenanceNotice()
  if (!text) return null

  return (
    <div
      data-maintenance-notice
      role="status"
      className="border-b border-amber-700/30 bg-amber-100 px-3 py-2 text-center text-xs leading-snug text-amber-950 sm:px-6"
    >
      {text}
    </div>
  )
}
