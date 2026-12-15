import "server-only"

import { eq } from "drizzle-orm"

import { db } from "@/server/db"
import { desktop } from "@kompyutah/db/schema"
import { env } from "@/server/env"

import { askHost } from "./host-rpc"
import { createHostRpcMethods } from "./host-runtime-methods"
import { DesktopRuntimeError, type DesktopRuntime } from "@kompyutah/guest"

async function desktopIdForUser(userId: string): Promise<string> {
  const [row] = await db
    .select({ id: desktop.id })
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)
  if (!row) {
    throw new DesktopRuntimeError(
      "No desktop row for this user",
      502,
      "DESKTOP_RUNTIME_ERROR"
    )
  }
  return row.id
}

async function desktopIdForSandbox(sandboxId: string): Promise<string> {
  const [row] = await db
    .select({ id: desktop.id })
    .from(desktop)
    .where(eq(desktop.sandboxId, sandboxId))
    .limit(1)
  if (!row) {
    throw new DesktopRuntimeError(
      "No desktop row for this sandbox",
      502,
      "DESKTOP_RUNTIME_ERROR"
    )
  }
  return row.id
}

export function createHostRpcRuntime(): DesktopRuntime {
  return createHostRpcMethods({
    ask: askHost,
    desktopIdForUser,
    desktopIdForSandbox,
    vncHost: env.MICROSANDBOX_VNC_HOST,
  })
}
