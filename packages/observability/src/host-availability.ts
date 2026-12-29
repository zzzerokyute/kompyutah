export type HostHeartbeatAlert = {
  event: "host.unavailable" | "host.heartbeat.stale" | "host.recovered"
  summary: string
  fingerprint: string
}

export type HostHeartbeatSnapshot = {
  knownIds: readonly string[]
  freshIds: readonly string[]
}

export type HostHeartbeatAlerter = {
  note: (snapshot: HostHeartbeatSnapshot) => HostHeartbeatAlert[]
}

/**
 * Turns host heartbeat snapshots into operator alerts. The first empty
 * snapshot after start is ignored so a scheduler restart does not page
 * before the first heartbeat window. Later empty or stale snapshots alert
 * once, and a return to fresh heartbeats alerts recovery once.
 */
export function createHostHeartbeatAlerter(): HostHeartbeatAlerter {
  let warmed = false
  let unavailable = false
  const stale = new Set<string>()

  return {
    note(snapshot) {
      const fresh = new Set(snapshot.freshIds)
      const known = new Set(snapshot.knownIds)
      const alerts: HostHeartbeatAlert[] = []

      if (fresh.size > 0) {
        if (unavailable) {
          alerts.push({
            event: "host.recovered",
            summary: "A desktop host heartbeat is fresh again.",
            fingerprint: "host.recovered",
          })
        }
        unavailable = false
        warmed = true
        for (const hostId of stale) {
          if (fresh.has(hostId) || !known.has(hostId)) stale.delete(hostId)
        }
        for (const hostId of known) {
          if (fresh.has(hostId) || stale.has(hostId)) continue
          stale.add(hostId)
          alerts.push({
            event: "host.heartbeat.stale",
            summary: "A desktop host heartbeat went stale.",
            fingerprint: "host.heartbeat.stale",
          })
        }
        return alerts
      }

      if (known.size > 0) {
        if (!unavailable) {
          alerts.push({
            event: "host.heartbeat.stale",
            summary: "Every known desktop host heartbeat is stale.",
            fingerprint: "host.heartbeat.stale",
          })
        }
        unavailable = true
        warmed = true
        for (const hostId of known) stale.add(hostId)
        return alerts
      }

      if (!warmed) {
        warmed = true
        return alerts
      }
      if (!unavailable) {
        alerts.push({
          event: "host.unavailable",
          summary: "No desktop host is available.",
          fingerprint: "host.unavailable",
        })
      }
      unavailable = true
      return alerts
    },
  }
}

export type HostRequestAlerter = {
  unavailable: () => HostHeartbeatAlert | null
  available: () => HostHeartbeatAlert | null
}

/** Alerts once when host RPC finds no subscriber, and once when a later call succeeds. */
export function createHostRequestAlerter(): HostRequestAlerter {
  let down = false
  return {
    unavailable() {
      if (down) return null
      down = true
      return {
        event: "host.unavailable",
        summary: "No desktop host is available.",
        fingerprint: "host.unavailable",
      }
    },
    available() {
      if (!down) return null
      down = false
      return {
        event: "host.recovered",
        summary: "The desktop host answered again.",
        fingerprint: "host.recovered",
      }
    },
  }
}
