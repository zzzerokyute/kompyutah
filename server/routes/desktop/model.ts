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
    lastActiveAt: NullableString,
    createdAt: t.String(),
    updatedAt: t.String(),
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

export const DesktopResponseSchema = t.Object({
  desktop: t.Union([DesktopModels.Record, t.Null()]),
  runtimeConfigured: t.Boolean(),
  mcpUrl: t.String(),
  initialMcpToken: t.Optional(NullableString),
})

export type DesktopModels = UnwrapModels<typeof DesktopModels>
export type DesktopRecordDto = DesktopModels["Record"]

export type DesktopResponse = {
  desktop: DesktopRecordDto | null
  runtimeConfigured: boolean
  mcpUrl: string
  initialMcpToken?: string | null
}
