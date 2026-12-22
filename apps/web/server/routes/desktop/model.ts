import { t, type UnwrapModels } from "elysia"

import type { HelpApproval } from "@kompyutah/desktop/server"
import type { EntitlementSummary } from "@kompyutah/plans"

export type DesktopStatus =
  | "stopped"
  | "starting"
  | "running"
  | "paused"
  | "error"

export type ViewerRole = "owner" | "admin" | "member"

const NullableString = t.Union([t.String(), t.Null()])
const NullableNumber = t.Union([t.Number(), t.Null()])
const SubscriptionStatus = t.Union([t.Literal("active"), t.Null()])

const StatusSchema = t.Union([
  t.Literal("stopped"),
  t.Literal("starting"),
  t.Literal("running"),
  t.Literal("paused"),
  t.Literal("error"),
])

const PlanIdSchema = t.Union([
  t.Literal("free"),
  t.Literal("personal"),
  t.Literal("team"),
])

const ViewerRoleSchema = t.Union([
  t.Literal("owner"),
  t.Literal("admin"),
  t.Literal("member"),
])

export const DesktopModels = {
  Record: t.Object({
    id: t.String(),
    sandboxId: NullableString,
    templateId: t.String(),
    imageVersion: t.String(),
    status: StatusSchema,
    vncUrl: NullableString,
    takeoverActive: t.Boolean(),
    takeoverByUserId: NullableString,
    takeoverByName: NullableString,
    sharedWithOrg: t.Boolean(),
    lastActiveAt: NullableString,
    createdAt: t.String(),
    updatedAt: t.String(),
  }),
  AuditLog: t.Object({
    id: t.String(),
    actor: t.String(),
    tool: t.String(),
    summary: t.String(),
    status: t.String(),
    createdAt: t.String(),
  }),
  Snapshot: t.Object({
    id: t.String(),
    name: t.String(),
    description: NullableString,
    e2bSnapshotId: t.String(),
    sourceSandboxId: NullableString,
    mode: t.Union([t.Literal("full"), t.Literal("filesystem")]),
    status: t.String(),
    createdAt: t.String(),
  }),
  Entitlement: t.Object({
    planId: PlanIdSchema,
    planName: t.String(),
    subscriptionStatus: SubscriptionStatus,
    rail: t.Union([t.Literal("dodo"), t.Literal("komp"), t.Null()]),
    endsAt: NullableString,
    source: t.Union([
      t.Literal("free"),
      t.Literal("user"),
      t.Literal("organization"),
    ]),
    sourceOrganizationId: NullableString,
    seats: NullableNumber,
    limits: t.Object({
      id: PlanIdSchema,
      name: t.String(),
      priceMonthlyCents: t.Number(),
      perSeat: t.Boolean(),
      trialDays: t.Number(),
      dailyMcpCallsLimit: NullableNumber,
      maxSnapshots: t.Number(),
      maxVaultItems: t.Number(),
      auditRetentionDays: t.Number(),
      sandboxTimeoutSeconds: t.Number(),
      sharedVncWatch: t.Boolean(),
      sharedVncTakeover: t.Boolean(),
      maxOrgSeatsDefault: t.Number(),
    }),
    usage: t.Object({
      mcpCallsToday: t.Number(),
      snapshotCount: t.Number(),
    }),
  }),
  DesktopOwner: t.Object({
    id: t.String(),
    name: t.String(),
    email: t.String(),
  }),
  TakeoverBody: t.Object({
    active: t.Boolean(),
  }),
  ShareBody: t.Object({
    sharedWithOrg: t.Boolean(),
  }),
  CreateSnapshotBody: t.Object({
    name: t.String({ minLength: 1, maxLength: 80 }),
    description: t.Optional(t.String({ maxLength: 240 })),
    mode: t.Optional(t.Union([t.Literal("full"), t.Literal("filesystem")])),
  }),
  DeleteSnapshotResponse: t.Object({
    deletedId: t.String(),
    snapshots: t.Array(
      t.Object({
        id: t.String(),
        name: t.String(),
        description: NullableString,
        e2bSnapshotId: t.String(),
        sourceSandboxId: NullableString,
        mode: t.Union([t.Literal("full"), t.Literal("filesystem")]),
        status: t.String(),
        createdAt: t.String(),
      })
    ),
  }),
  OrgEntitlement: t.Object({
    planId: t.Union([t.Literal("free"), t.Literal("team")]),
    subscriptionStatus: SubscriptionStatus,
    seatsLimit: t.Number(),
    maxMembers: t.Number(),
    memberCount: t.Number(),
    sharedTakeoverEnabled: t.Boolean(),
  }),
  TeamMemberDesktop: t.Object({
    userId: t.String(),
    name: t.String(),
    email: t.String(),
    image: NullableString,
    role: t.String(),
    desktopId: NullableString,
    status: StatusSchema,
    takeoverActive: t.Boolean(),
    takeoverByUserId: NullableString,
    takeoverByName: NullableString,
    sharedWithOrg: t.Boolean(),
    canView: t.Boolean(),
    lastActiveAt: NullableString,
  }),
  TeamDesktopsResponse: t.Object({
    organization: t.Object({
      id: t.String(),
      name: t.String(),
      slug: t.String(),
    }),
    viewerRole: ViewerRoleSchema,
    orgEntitlement: t.Object({
      planId: t.Union([t.Literal("free"), t.Literal("team")]),
      subscriptionStatus: SubscriptionStatus,
      seatsLimit: t.Number(),
      maxMembers: t.Number(),
      memberCount: t.Number(),
      sharedTakeoverEnabled: t.Boolean(),
    }),
    members: t.Array(
      t.Object({
        userId: t.String(),
        name: t.String(),
        email: t.String(),
        image: NullableString,
        role: t.String(),
        desktopId: NullableString,
        status: StatusSchema,
        takeoverActive: t.Boolean(),
        takeoverByUserId: NullableString,
        takeoverByName: NullableString,
        sharedWithOrg: t.Boolean(),
        canView: t.Boolean(),
        lastActiveAt: NullableString,
      })
    ),
  }),
  ErrorResponse: t.Object({
    code: t.String(),
    message: t.String(),
  }),
}

export type DesktopModels = UnwrapModels<typeof DesktopModels>
export type DesktopRecordDto = DesktopModels["Record"]
export type AuditLogDto = DesktopModels["AuditLog"]
export type SnapshotDto = DesktopModels["Snapshot"]
export type DesktopOwnerDto = DesktopModels["DesktopOwner"]
export type OrgEntitlementDto = DesktopModels["OrgEntitlement"]
export type TeamMemberDesktopDto = DesktopModels["TeamMemberDesktop"]
export type TeamDesktopsResponse = DesktopModels["TeamDesktopsResponse"]

const HelpApprovalFieldSchema = t.Object({
  label: t.String(),
  text: t.String(),
  hiddenBytes: t.Number(),
})

export const PendingHelpSchema = t.Object({
  id: t.String(),
  kind: t.Union([
    t.Literal("2fa"),
    t.Literal("captcha"),
    t.Literal("sso"),
    t.Literal("push"),
    t.Literal("passkey"),
    t.Literal("vault_approval"),
  ]),
  host: t.String(),
  reason: t.Union([t.String(), t.Null()]),
  approval: t.Union([
    t.Object({
      title: t.String(),
      claim: t.Union([t.String(), t.Null()]),
      fields: t.Array(HelpApprovalFieldSchema),
      details: t.Array(HelpApprovalFieldSchema),
      hiddenFields: t.Number(),
    }),
    t.Null(),
  ]),
  activity: t.Union([t.String(), t.Null()]),
  createdAt: t.String(),
  expiresAt: t.Union([t.String(), t.Null()]),
})

export const SettleHelpBody = t.Object({
  requestId: t.String(),
  outcome: t.Union([t.Literal("done"), t.Literal("declined")]),
  note: t.Optional(t.String()),
})

export const DesktopImageUpdateSchema = t.Object({
  currentVersion: t.String(),
  latestVersion: t.String(),
  available: t.Boolean(),
  summary: t.String(),
  highlights: t.Array(t.String()),
})

export const DesktopResponseSchema = t.Object({
  desktop: t.Union([DesktopModels.Record, t.Null()]),
  auditLogs: t.Array(DesktopModels.AuditLog),
  snapshots: t.Array(DesktopModels.Snapshot),
  entitlement: DesktopModels.Entitlement,
  runtimeConfigured: t.Boolean(),
  mcpUrl: t.String(),
  owner: DesktopModels.DesktopOwner,
  viewerRole: ViewerRoleSchema,
  readOnly: t.Boolean(),
  canTakeover: t.Boolean(),
  pendingHelp: t.Array(PendingHelpSchema),
  imageUpdate: DesktopImageUpdateSchema,
})

export type DesktopResponse = {
  desktop: DesktopRecordDto | null
  auditLogs: AuditLogDto[]
  snapshots: SnapshotDto[]
  entitlement: EntitlementSummary
  runtimeConfigured: boolean
  mcpUrl: string
  owner: DesktopOwnerDto
  viewerRole: ViewerRole
  readOnly: boolean
  canTakeover: boolean
  pendingHelp: {
    id: string
    kind: HelpKindNotice
    host: string
    reason: string | null
    approval: HelpApproval | null
    activity: string | null
    createdAt: string
    expiresAt: string | null
  }[]
  imageUpdate: {
    currentVersion: string
    latestVersion: string
    available: boolean
    summary: string
    highlights: string[]
  }
}

type HelpKindNotice =
  | "2fa"
  | "captcha"
  | "sso"
  | "push"
  | "passkey"
  | "vault_approval"
