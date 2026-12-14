export type DesktopPhase =
  | "stopped"
  | "starting"
  | "running"
  | "pausing"
  | "paused"
  | "error"

export type HostRecord = {
  id: string
  agentUrl: string
  vncHost: string
  maxRunning: number
  lastSeenAt: Date
}

export type Placement = {
  desktopId: string
  userId: string
  hostId: string | null
  sandboxId: string | null
  phase: DesktopPhase
  vncPort: number | null
}

export type DesktopCommand = {
  commandId: string
  desktopId: string
  action:
    | "ensure-running"
    | "ensure-paused"
    | "ensure-stopped"
    | "capture-snapshot"
  snapshotId?: string
}

export type HostGuestRequest =
  | DesktopCommand
  | {
      commandId: string
      desktopId: string
      action: "status" | "observe"
    }
  | {
      commandId: string
      desktopId: string
      action: "shell"
      command: string
    }

export type HostGuestReply = {
  sandboxId: string | null
  phase: string
  stdout?: string
  stderr?: string
  exitCode?: number
}

export type HostCapacity = {
  hostId: string
  maxRunning: number
  running: number
  memAvailableMib: number | null
  vmMemoryMib: number
  seenAt: string
}

export type ObservedSandbox =
  | "running"
  | "paused"
  | "stopped"
  | "crashed"
  | "missing"

export type ReconciledDesktopStatus = DesktopPhase

export type MemoryReleaseStep = "stop" | "resume-then-stop" | "none"
