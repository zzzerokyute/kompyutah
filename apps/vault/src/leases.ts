import { randomBytes } from "node:crypto"

import type { RedeemedLease } from "@kompyutah/vault"

const DEFAULT_TTL_MS = 15_000

type LeaseEntry = {
  payload: RedeemedLease
  expiresAtMs: number
}

export type LeaseStore = {
  issue(payload: RedeemedLease): { leaseId: string; expiresAt: string }
  redeem(leaseId: string, expectedDesktopId: string): RedeemedLease | null
}

export function createLeaseStore(options?: {
  ttlMs?: number
  now?: () => number
}): LeaseStore {
  const ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS
  const now = options?.now ?? (() => Date.now())
  const entries = new Map<string, LeaseEntry>()

  function sweep(atMs: number): void {
    for (const [id, entry] of entries) {
      if (entry.expiresAtMs <= atMs) {
        entries.delete(id)
      }
    }
  }

  return {
    issue(payload) {
      const atMs = now()
      sweep(atMs)
      const leaseId = randomBytes(24).toString("base64url")
      const expiresAtMs = atMs + ttlMs
      entries.set(leaseId, { payload, expiresAtMs })
      return {
        leaseId,
        expiresAt: new Date(expiresAtMs).toISOString(),
      }
    },
    redeem(leaseId, expectedDesktopId) {
      const atMs = now()
      const entry = entries.get(leaseId)
      if (!entry) return null
      // Always delete immediately so every lease is strictly single-use.
      entries.delete(leaseId)
      if (entry.expiresAtMs <= atMs) return null
      if (entry.payload.desktopId !== expectedDesktopId) return null
      return entry.payload
    },
  }
}
