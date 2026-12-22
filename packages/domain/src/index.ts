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

export type {
  DesktopImageRelease,
  DesktopImageUpdate,
} from "./desktop-versions"
export {
  DESKTOP_IMAGE_RELEASES,
  LEGACY_DESKTOP_VERSION,
  describeDesktopUpdate,
  latestDesktopRelease,
} from "./desktop-versions"
export { DESKTOP_IDLE_MINUTES, DESKTOP_IDLE_MS_DEFAULT } from "./idle"
export {
  DESKTOP_TRANSITION_GRACE_MS,
  activityTouchesDesktop,
  admitRunningDesktop,
  desktopIsIdle,
  desktopSessionEndsAt,
  desktopSessionExpired,
  desktopSessionLimitSeconds,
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
} from "./lifecycle"
