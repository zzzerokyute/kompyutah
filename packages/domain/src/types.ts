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
  sandboxId?: string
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
      sandboxId?: string
      action: "status" | "observe"
    }
  | {
      commandId: string
      desktopId: string
      sandboxId?: string
      action: "shell"
      command: string
    }

export type IdleGuestPhase =
  | "stopped"
  | "starting"
  | "pausing"
  | "paused"
  | "error"
  | "crashed"
  | "missing"

type GuestReplyText = {
  stdout?: string
  stderr?: string
  exitCode?: number
}

export type HostGuestReply =
  | (GuestReplyText & {
      sandboxId: string
      phase: "running"
      vncPort: number
    })
  | (GuestReplyText & {
      sandboxId: string | null
      phase: IdleGuestPhase
    })

export type HostCapacity = {
  hostId: string
  maxRunning: number
  running: number
  memAvailableMib: number | null
  vmMemoryMib: number
  vncHost: string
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
