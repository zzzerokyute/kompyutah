export function maintenanceNotice(
  value: string | undefined = process.env.MAINTENANCE_NOTICE
): string | null {
  const text = value?.trim() ?? ""
  return text.length > 0 ? text : null
}
