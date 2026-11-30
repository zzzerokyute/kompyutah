import { Elysia } from "elysia"

import { auth } from "@/server/auth"

import { DesktopModels, DesktopResponseSchema } from "./model"
import {
  getDesktopForUser,
  pauseDesktop,
  rotateMcpToken,
  setTakeoverState,
  startOrResumeDesktop,
} from "./service"

const requireAuth = new Elysia({ name: "desktop-auth" }).macro({
  auth: {
    async derive({ status, request: { headers } }) {
      const session = await auth.api.getSession({ headers })
      if (!session) {
        return status(401, {
          code: "UNAUTHORIZED",
          message: "Authentication required",
        })
      }
      return {
        user: session.user,
        session: session.session,
      }
    },
  },
})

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
    ({ user }) => getDesktopForUser(user.id)
  )
  .post(
    "/start",
    {
      auth: true,
      response: {
        200: DesktopResponseSchema,
        401: DesktopModels.ErrorResponse,
        502: DesktopModels.ErrorResponse,
        503: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, status }) => {
      const result = await startOrResumeDesktop(user.id)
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
    "/pause",
    {
      auth: true,
      response: {
        200: DesktopResponseSchema,
        401: DesktopModels.ErrorResponse,
        404: DesktopModels.ErrorResponse,
        502: DesktopModels.ErrorResponse,
        503: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, status }) => {
      const result = await pauseDesktop(user.id)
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
    ({ user, body }) => setTakeoverState(user.id, body.active)
  )
  .post(
    "/token/rotate",
    {
      auth: true,
      response: {
        200: DesktopModels.RotateTokenResponse,
        401: DesktopModels.ErrorResponse,
      },
    },
    ({ user }) => rotateMcpToken(user.id)
  )
