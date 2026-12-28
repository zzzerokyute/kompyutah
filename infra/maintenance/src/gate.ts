export type MaintenanceEnv = {
  PREVIEW?: string
  MAINTENANCE_BYPASS?: string
  MAINTENANCE?: {
    get(key: string): Promise<string | null>
  }
}

export function isPreview(env: MaintenanceEnv): boolean {
  return env.PREVIEW === "1"
}

export async function maintenanceEnabled(
  env: MaintenanceEnv
): Promise<boolean> {
  if (isPreview(env)) return true
  if (!env.MAINTENANCE) return false
  return (await env.MAINTENANCE.get("enabled")) === "1"
}

export function bypassAllowed(
  request: Request,
  env: MaintenanceEnv
): boolean {
  const secret = env.MAINTENANCE_BYPASS?.trim()
  if (!secret) return false
  const header = request.headers.get("x-kompyutah-maintenance-bypass") ?? ""
  if (header.length !== secret.length) return false
  let mismatch = 0
  for (let i = 0; i < secret.length; i += 1) {
    mismatch |= header.charCodeAt(i) ^ secret.charCodeAt(i)
  }
  return mismatch === 0
}
