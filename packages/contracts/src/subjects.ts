function subjectToken(id: string): string {
  if (typeof id !== "string" || id.length === 0) {
    throw new Error("id is empty")
  }
  return id
}

export function cmdHostSubject(hostId: string): string {
  return `cmd.host.${subjectToken(hostId)}`
}

export function rpcHostSubject(hostId: string): string {
  return `rpc.host.${subjectToken(hostId)}`
}

export function factDesktopSubject(desktopId: string): string {
  return `fact.desktop.${subjectToken(desktopId)}`
}

export function factHostCapacitySubject(hostId: string): string {
  return `fact.host.${subjectToken(hostId)}.capacity`
}
