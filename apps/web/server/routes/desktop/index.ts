import { Elysia, t } from "elysia"

import {
  authorizeVncProxy,
  listSnapshotsForDesktop,
  parseVncHttpPath,
} from "@kompyutah/desktop/server"
import { devSessionLimitSeconds } from "@/server/lib/desktop-session-limit"
import { proxyVncAsset } from "@/server/lib/desktop-vnc/http"
import { noteDesktopProvisionFailure } from "@/server/lib/observe"
import { requireAuth } from "@/server/lib/require-auth"

import { DesktopModels, DesktopResponseSchema, SettleHelpBody } from "./model"
import {
  createDesktopSnapshot,
  deleteDesktopSnapshot,
  getDesktopForUser,
  getTeamMemberDesktop,
  listTeamDesktops,
  pauseDesktop,
  restoreDesktopSnapshot,
  setDesktopSharing,
  setTakeoverState,
  setTeamMemberTakeover,
  settleDesktopHelp,
  startOrResumeDesktop,
  terminateDesktop,
  upgradeDesktop,
} from "./service"

export const desktopRoutes = new Elysia({ prefix: "/desktop" })
  .use(requireAuth)
  .get(
    "/",
    {
      auth: true,
      response: {
        200: DesktopResponseSchema,
        401: DesktopModels.ErrorResponse,
      },
    },
    ({ user, session }) =>
      getDesktopForUser(user.id, session.activeOrganizationId)
  )
  .post(
    "/start",
    {
      auth: true,
      response: {
        200: DesktopResponseSchema,
        401: DesktopModels.ErrorResponse,
        409: DesktopModels.ErrorResponse,
        502: DesktopModels.ErrorResponse,
        503: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, session, status, request }) => {
      const result = await startOrResumeDesktop(
        user.id,
        session.activeOrganizationId,
        {
          shorterSessionSeconds: devSessionLimitSeconds(
            request.headers.get("cookie"),
            process.env.NODE_ENV
          ),
        }
      )
      if (!result.ok) {
        if (result.status === 502 || result.status === 503) {
          noteDesktopProvisionFailure({
            summary: result.message,
          })
        }
        return status(result.status, {
          code: result.code,
          message: result.message,
        })
      }
      return result.data
    }
  )
  .post(
    "/pause",
    {
      auth: true,
      response: {
        200: DesktopResponseSchema,
        401: DesktopModels.ErrorResponse,
        404: DesktopModels.ErrorResponse,
        409: DesktopModels.ErrorResponse,
        502: DesktopModels.ErrorResponse,
        503: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, session, status }) => {
      const result = await pauseDesktop(user.id, session.activeOrganizationId)
      if (!result.ok) {
        return status(result.status, {
          code: result.code,
          message: result.message,
        })
      }
      return result.data
    }
  )
  .post(
    "/terminate",
    {
      auth: true,
      response: {
        200: DesktopResponseSchema,
        401: DesktopModels.ErrorResponse,
        404: DesktopModels.ErrorResponse,
        409: DesktopModels.ErrorResponse,
        502: DesktopModels.ErrorResponse,
        503: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, session, status }) => {
      const result = await terminateDesktop(
        user.id,
        session.activeOrganizationId
      )
      if (!result.ok) {
        return status(result.status, {
          code: result.code,
          message: result.message,
        })
      }
      return result.data
    }
  )
  .post(
    "/upgrade",
    {
      auth: true,
      response: {
        200: DesktopResponseSchema,
        401: DesktopModels.ErrorResponse,
        404: DesktopModels.ErrorResponse,
        409: DesktopModels.ErrorResponse,
        501: DesktopModels.ErrorResponse,
        502: DesktopModels.ErrorResponse,
        503: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, session, status, request }) => {
      const result = await upgradeDesktop(
        user.id,
        session.activeOrganizationId,
        {
          shorterSessionSeconds: devSessionLimitSeconds(
            request.headers.get("cookie"),
            process.env.NODE_ENV
          ),
        }
      )
      if (!result.ok) {
        return status(result.status, {
          code: result.code,
          message: result.message,
        })
      }
      return result.data
    }
  )
  .post(
    "/takeover",
    {
      auth: true,
      body: DesktopModels.TakeoverBody,
      response: {
        200: DesktopResponseSchema,
        401: DesktopModels.ErrorResponse,
      },
    },
    ({ user, session, body }) =>
      setTakeoverState(user.id, body.active, session.activeOrganizationId)
  )
  .post(
    "/help/resolve",
    {
      auth: true,
      body: SettleHelpBody,
      response: {
        200: DesktopResponseSchema,
        400: DesktopModels.ErrorResponse,
        401: DesktopModels.ErrorResponse,
        402: DesktopModels.ErrorResponse,
        403: DesktopModels.ErrorResponse,
        404: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, session, body, status }) => {
      const result = await settleDesktopHelp({
        actorUserId: user.id,
        ownerUserId: user.id,
        organizationId: session.activeOrganizationId,
        requestId: body.requestId,
        outcome: body.outcome,
        note: body.note,
      })
      if (!result.ok) {
        return status(result.status, {
          code: result.code,
          message: result.message,
        })
      }
      return result.data
    }
  )
  .post(
    "/share",
    {
      auth: true,
      body: DesktopModels.ShareBody,
      response: {
        200: DesktopResponseSchema,
        401: DesktopModels.ErrorResponse,
      },
    },
    ({ user, session, body }) =>
      setDesktopSharing(
        user.id,
        body.sharedWithOrg,
        session.activeOrganizationId
      )
  )
  .get(
    "/snapshots",
    {
      auth: true,
      response: {
        200: t.Array(DesktopModels.Snapshot),
        401: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, session }) => {
      const state = await getDesktopForUser(
        user.id,
        session.activeOrganizationId
      )
      return state.desktop ? listSnapshotsForDesktop(state.desktop.id) : []
    }
  )
  .post(
    "/snapshots",
    {
      auth: true,
      body: DesktopModels.CreateSnapshotBody,
      response: {
        200: DesktopResponseSchema,
        401: DesktopModels.ErrorResponse,
        402: DesktopModels.ErrorResponse,
        409: DesktopModels.ErrorResponse,
        502: DesktopModels.ErrorResponse,
        503: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, session, body, status }) => {
      const result = await createDesktopSnapshot(
        user.id,
        body,
        "human",
        session.activeOrganizationId
      )
      if (!result.ok) {
        return status(result.status, {
          code: result.code,
          message: result.message,
        })
      }
      return result.data
    }
  )
  .post(
    "/snapshots/:snapshotId/restore",
    {
      auth: true,
      params: t.Object({ snapshotId: t.String() }),
      response: {
        200: DesktopResponseSchema,
        401: DesktopModels.ErrorResponse,
        404: DesktopModels.ErrorResponse,
        409: DesktopModels.ErrorResponse,
        502: DesktopModels.ErrorResponse,
        503: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, session, params, status }) => {
      const result = await restoreDesktopSnapshot(
        user.id,
        params.snapshotId,
        "human",
        session.activeOrganizationId
      )
      if (!result.ok) {
        return status(result.status, {
          code: result.code,
          message: result.message,
        })
      }
      return result.data
    }
  )
  .delete(
    "/snapshots/:snapshotId",
    {
      auth: true,
      params: t.Object({ snapshotId: t.String() }),
      response: {
        200: DesktopModels.DeleteSnapshotResponse,
        401: DesktopModels.ErrorResponse,
        404: DesktopModels.ErrorResponse,
        502: DesktopModels.ErrorResponse,
        503: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, params, status }) => {
      const result = await deleteDesktopSnapshot(user.id, params.snapshotId)
      if (!result.ok) {
        return status(result.status, {
          code: result.code,
          message: result.message,
        })
      }
      return {
        deletedId: result.deletedId,
        snapshots: result.snapshots,
      }
    }
  )
  .get(
    "/team",
    {
      auth: true,
      query: t.Object({
        organizationId: t.Optional(t.String()),
      }),
      response: {
        200: DesktopModels.TeamDesktopsResponse,
        400: DesktopModels.ErrorResponse,
        401: DesktopModels.ErrorResponse,
        403: DesktopModels.ErrorResponse,
        404: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, session, query, status }) => {
      const orgId = query.organizationId ?? session.activeOrganizationId
      if (!orgId) {
        return status(400, {
          code: "NO_ACTIVE_ORGANIZATION",
          message: "Select or create an organization first.",
        })
      }
      const result = await listTeamDesktops(user.id, orgId)
      if (!result.ok) {
        return status(result.status, {
          code: result.code,
          message: result.message,
        })
      }
      return result.data
    }
  )
  .get(
    "/team/:memberUserId",
    {
      auth: true,
      params: t.Object({ memberUserId: t.String() }),
      query: t.Object({
        organizationId: t.Optional(t.String()),
      }),
      response: {
        200: DesktopResponseSchema,
        400: DesktopModels.ErrorResponse,
        401: DesktopModels.ErrorResponse,
        403: DesktopModels.ErrorResponse,
        404: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, session, params, query, status }) => {
      const orgId = query.organizationId ?? session.activeOrganizationId
      if (!orgId) {
        return status(400, {
          code: "NO_ACTIVE_ORGANIZATION",
          message: "Select or create an organization first.",
        })
      }
      const result = await getTeamMemberDesktop(
        user.id,
        orgId,
        params.memberUserId
      )
      if (!result.ok) {
        return status(result.status, {
          code: result.code,
          message: result.message,
        })
      }
      return result.data
    }
  )
  .post(
    "/team/:memberUserId/takeover",
    {
      auth: true,
      params: t.Object({ memberUserId: t.String() }),
      query: t.Object({
        organizationId: t.Optional(t.String()),
      }),
      body: DesktopModels.TakeoverBody,
      response: {
        200: DesktopResponseSchema,
        400: DesktopModels.ErrorResponse,
        401: DesktopModels.ErrorResponse,
        402: DesktopModels.ErrorResponse,
        403: DesktopModels.ErrorResponse,
        404: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, session, params, query, body, status }) => {
      const orgId = query.organizationId ?? session.activeOrganizationId
      if (!orgId) {
        return status(400, {
          code: "NO_ACTIVE_ORGANIZATION",
          message: "Select or create an organization first.",
        })
      }
      const result = await setTeamMemberTakeover(
        user.id,
        orgId,
        params.memberUserId,
        body.active
      )
      if (!result.ok) {
        return status(result.status, {
          code: result.code,
          message: result.message,
        })
      }
      return result.data
    }
  )
  .post(
    "/team/:memberUserId/help/resolve",
    {
      auth: true,
      params: t.Object({ memberUserId: t.String() }),
      query: t.Object({
        organizationId: t.Optional(t.String()),
      }),
      body: SettleHelpBody,
      response: {
        200: DesktopResponseSchema,
        400: DesktopModels.ErrorResponse,
        401: DesktopModels.ErrorResponse,
        402: DesktopModels.ErrorResponse,
        403: DesktopModels.ErrorResponse,
        404: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, session, params, query, body, status }) => {
      const orgId = query.organizationId ?? session.activeOrganizationId
      const result = await settleDesktopHelp({
        actorUserId: user.id,
        ownerUserId: params.memberUserId,
        organizationId: orgId,
        requestId: body.requestId,
        outcome: body.outcome,
        note: body.note,
      })
      if (!result.ok) {
        return status(result.status, {
          code: result.code,
          message: result.message,
        })
      }
      return result.data
    }
  )
  .get("/vnc/*", { auth: true }, async ({ request, status }) => {
    const parsed = parseVncHttpPath(new URL(request.url).pathname)
    if (!parsed) {
      return status(404, {
        code: "VNC_ASSET_NOT_FOUND",
        message: "Not found.",
      })
    }
    const decision = await authorizeVncProxy(parsed.desktopId, request.headers)
    if (!decision.ok) {
      return status(decision.status, {
        code: decision.code,
        message: decision.message,
      })
    }
    return proxyVncAsset(
      request,
      decision.vncHost,
      decision.upstreamPort,
      parsed.asset
    )
  })
