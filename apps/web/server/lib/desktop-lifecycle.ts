export type {
  DesktopCommand,
  DesktopPhase,
  HostCapacity,
  HostRecord,
  MemoryReleaseStep,
  ObservedSandbox,
  Placement,
  ReconciledDesktopStatus,
} from "@kompyutah/domain"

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
  desktopFieldsAfterStop,
  snapshotRowAfterDelete,
  startClaimIsOpen,
  transitionGraceExpired,
} from "@kompyutah/domain"
