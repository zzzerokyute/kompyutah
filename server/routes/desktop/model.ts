import { t, type UnwrapModels } from "elysia"

export type DesktopStatus =
  | "stopped"
  | "starting"
  | "running"
  | "paused"
  | "error"

const NullableString = t.Union([t.String(), t.Null()])

export const DesktopModels = {
  Record: t.Object({
    id: t.String(),
    sandboxId: NullableString,
    templateId: t.String(),
    status: t.Union([
      t.Literal("stopped"),
      t.Literal("starting"),
      t.Literal("running"),
      t.Literal("paused"),
      t.Literal("error"),
    ]),
    vncUrl: NullableString,
    mcpTokenPrefix: NullableString,
    takeoverActive: t.Boolean(),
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
  TakeoverBody: t.Object({
    active: t.Boolean(),
  }),
  RotateTokenResponse: t.Object({
    token: t.String(),
    prefix: t.String(),
    mcpUrl: t.String(),
  }),
  ErrorResponse: t.Object({
    code: t.String(),
    message: t.String(),
  }),
}

export type DesktopModels = UnwrapModels<typeof DesktopModels>
export type DesktopRecordDto = DesktopModels["Record"]
export type AuditLogDto = DesktopModels["AuditLog"]

export const DesktopResponseSchema = t.Object({
  desktop: t.Union([DesktopModels.Record, t.Null()]),
  auditLogs: t.Array(DesktopModels.AuditLog),
  runtimeConfigured: t.Boolean(),
  mcpUrl: t.String(),
  initialMcpToken: t.Optional(NullableString),
})

export type DesktopResponse = {
  desktop: DesktopRecordDto | null
  auditLogs: AuditLogDto[]
  runtimeConfigured: boolean
  mcpUrl: string
  initialMcpToken?: string | null
}
