export type AuthSpikeTracker = {
  note: (status: number, path?: string) => boolean
}

export function createAuthSpikeTracker(options?: {
  threshold?: number
  windowMs?: number
  now?: () => number
}): AuthSpikeTracker {
  const threshold = options?.threshold ?? 20
  const windowMs = options?.windowMs ?? 60_000
  const now = options?.now ?? Date.now
  let windowStart = now()
  let count = 0
  let alerted = false

  return {
    note(status: number): boolean {
      if (status !== 401 && status !== 403) return false
      const current = now()
      if (current - windowStart >= windowMs) {
        windowStart = current
        count = 0
        alerted = false
      }
      count += 1
      if (!alerted && count >= threshold) {
        alerted = true
        return true
      }
      return false
    },
  }
}
