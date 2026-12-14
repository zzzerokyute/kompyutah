export { authorizeVncProxy } from "./access"
export { decideVncProxy, type VncProxyDecision } from "./gate"
export {
  handleVncUpgrade,
  headersFromNode,
  vncUpstreamWebSocketUrl,
} from "./upgrade-handler"
export {
  closeDesktopFactPublisher,
  parseDesktopFact,
  publishDesktopFact,
  type DesktopFact,
} from "./facts"
export {
  authorizeDesktopStream,
  normalizeStatus,
  getStreamSyncPayload,
  listRecentAuditLogs,
  listSnapshotsForDesktop,
  resolveTakeoverByName,
  toAuditDto,
  toDto,
  toSnapshotDto,
  touchDesktopInput,
} from "./stream"
export {
  isStripeConfigured,
  resolveOrgEntitlement,
  resolveUserEntitlements,
} from "./entitlements"
export * from "./human-help-db"
export * from "./human-help"
export { decideTeammateDesktopAccess } from "./teammate-access"
export { configuredDesktopTemplateId } from "./template-id"
export { parseVncHttpPath, toBrowserVncUrl } from "./url"
