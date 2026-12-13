import { realtimeListenPort, realtimePublicOrigin } from "@/lib/realtime-origin"
import { auth } from "@/server/auth"
import { authorizeVncProxy } from "@/server/lib/desktop-vnc/access"
import {
  authorizeDesktopStream,
  getStreamSyncPayload,
  touchDesktopInput,
} from "@/server/routes/desktop/service"

import { readMsbDoctor } from "./doctor"
import { startRealtime } from "./serve"

function appOrigin(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim() ||
    "http://localhost:3000"
  return new URL(raw).origin
}

const vnc = readMsbDoctor()
const port = realtimeListenPort()
const running = await startRealtime({
  port,
  vnc,
  appOrigin: appOrigin(),
  authorizeEvents: async ({ headers, desktopId, organizationId }) => {
    const session = await auth.api.getSession({ headers })
    if (!session) {
      return {
        ok: false,
        status: 401,
        code: "UNAUTHORIZED",
        message: "Authentication required",
      }
    }
    const orgId = organizationId ?? session.session.activeOrganizationId ?? null
    const authz = await authorizeDesktopStream(
      session.user.id,
      orgId,
      desktopId
    )
    if (!authz.ok) return authz
    return {
      ...authz,
      viewerUserId: session.user.id,
      organizationId: orgId,
    }
  },
  syncPayload: (input) =>
    getStreamSyncPayload(
      input.desktopId,
      input.ownerUserId,
      input.organizationId,
      input.readOnly
    ),
  authorizeVnc: authorizeVncProxy,
  noteInput: (desktopId, at) => {
    void touchDesktopInput(desktopId, at)
  },
})

console.log(
  JSON.stringify({
    ready: true,
    port: running.port,
    vnc,
    origin: realtimePublicOrigin(),
  })
)
