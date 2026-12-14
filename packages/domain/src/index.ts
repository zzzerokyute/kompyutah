export type {
  DesktopCommand,
  DesktopPhase,
  HostCapacity,
  HostGuestReply,
  IdleGuestPhase,
  HostGuestRequest,
  HostRecord,
  MemoryReleaseStep,
  ObservedSandbox,
  Placement,
  ReconciledDesktopStatus,
} from "./types"

export {
  DESKTOP_TRANSITION_GRACE_MS,
  activityTouchesDesktop,
  admitRunningDesktop,
  desktopIsIdle,
  memoryReleaseSteps,
  parseMemAvailableMib,
  pauseWasRequested,
  reconcileDesktopStatus,
  shouldAttachDesktopStream,
  shouldStopDuringReconcile,
  snapshotRowAfterDelete,
  startClaimIsOpen,
  transitionGraceExpired,
} from "./lifecycle"
