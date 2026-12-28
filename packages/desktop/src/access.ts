import { eq } from "drizzle-orm"

import { auth } from "@kompyutah/auth"
import { db } from "@kompyutah/db"
import { desktop, host } from "@kompyutah/db/schema"

import { decideVncProxy, type VncProxyDecision } from "./gate"
import { authorizeDesktopStream } from "./stream"

export async function authorizeVncProxy(
  desktopId: string,
  headers: Headers
): Promise<VncProxyDecision> {
  const session = await auth.api.getSession({ headers })
  if (!session) {
    return decideVncProxy({
      sessionUserId: null,
      desktop: null,
      stream: null,
    })
  }

  const [row] = await db
    .select({
      userId: desktop.userId,
      sandboxId: desktop.sandboxId,
      status: desktop.status,
      vncPort: desktop.vncPort,
      vncHost: host.vncHost,
    })
    .from(desktop)
    .leftJoin(host, eq(desktop.hostId, host.id))
    .where(eq(desktop.id, desktopId))
    .limit(1)

  const stream = await authorizeDesktopStream(
    session.user.id,
    session.session.activeOrganizationId ?? null,
    desktopId
  )

  return decideVncProxy({
    allowedHosts: (process.env.VNC_PROXY_HOSTS ?? "127.0.0.1")
      .split(",")
      .map((host) => host.trim()),
    sessionUserId: session.user.id,
    desktop: row
      ? {
          id: desktopId,
          userId: row.userId,
          sandboxId: row.sandboxId,
          status: row.status,
          vncPort: row.vncPort,
          vncHost: row.vncHost,
        }
      : null,
    inputControl: stream.ok ? !stream.readOnly : false,
    stream: stream.ok
      ? { ok: true }
      : {
          ok: false,
          status: stream.status,
          code: stream.code,
          message: stream.message,
        },
  })
}
