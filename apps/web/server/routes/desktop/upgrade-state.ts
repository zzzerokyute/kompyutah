import { and, eq, lt, ne, notInArray, or } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import { desktop } from "@kompyutah/db/schema"
import {
  DESKTOP_TRANSITION_GRACE_MS,
  describeDesktopUpdate,
  desktopSessionEndsAt,
  transitionGraceExpired,
  type DesktopImageUpdate,
} from "@kompyutah/domain"

import {
  DESKTOP_UPGRADE_RPC_TIMEOUT_MS,
  HOST_RPC_TIMEOUT_MS,
} from "../../lib/desktop-runtime/host-rpc-outcome"

type DesktopRow = typeof desktop.$inferSelect

export const UPGRADING = "upgrading"

export const DESKTOP_UPGRADE_CLAIM_MS =
  DESKTOP_UPGRADE_RPC_TIMEOUT_MS + HOST_RPC_TIMEOUT_MS + 60_000

export function upgradeClaimHeld(
  row: Pick<DesktopRow, "status" | "updatedAt">,
  now: Date
): boolean {
  return (
    row.status === UPGRADING &&
    !transitionGraceExpired(row.updatedAt, now, DESKTOP_UPGRADE_CLAIM_MS)
  )
}

export async function claimDesktopUpgrade(
  db: Pick<NodePgDatabase, "update">,
  row: DesktopRow,
  input: { now: Date; sessionEndsAt: Date | null }
): Promise<DesktopRow | null> {
  const staleBefore = new Date(
    input.now.getTime() - DESKTOP_TRANSITION_GRACE_MS
  )
  const [claimed] = await db
    .update(desktop)
    .set({
      status: UPGRADING,
      vncUrl: null,
      sessionEndsAt: input.sessionEndsAt,
      updatedAt: input.now,
    })
    .where(
      and(
        eq(desktop.id, row.id),
        eq(desktop.status, row.status),
        eq(desktop.imageVersion, row.imageVersion),
        ne(desktop.status, UPGRADING),
        or(
          notInArray(desktop.status, ["starting", "pausing"]),
          lt(desktop.updatedAt, staleBefore)
        )
      )
    )
    .returning()
  return claimed ?? null
}

export function sessionEndsAtDuringUpgrade(
  row: Pick<DesktopRow, "status" | "sessionEndsAt">,
  now: Date,
  limitSeconds: number
): Date | null {
  if (row.status === "running" && row.sessionEndsAt) return row.sessionEndsAt
  return desktopSessionEndsAt(now, limitSeconds)
}

export function isNewerImage(candidate: string, current: string): boolean {
  return candidate.localeCompare(current, "en", { numeric: true }) > 0
}

export function imageVersionAfterBoot(input: {
  provisioned: boolean
  recorded: string
  latest: string
}): string {
  return input.provisioned ? input.latest : input.recorded
}

export function imageVersionAfterRestore(
  versionFile: string | null | undefined
): string {
  const version = versionFile?.trim() ?? ""
  return version.length > 0 ? version : "1"
}

export function desktopUpdateOffer(input: {
  row: Pick<DesktopRow, "status" | "sandboxId" | "imageVersion"> | null
  runtimeCanUpgrade: boolean
  latestVersion?: string
}): DesktopImageUpdate {
  const update = describeDesktopUpdate(
    input.row?.imageVersion,
    input.latestVersion
  )
  return {
    ...update,
    available:
      input.runtimeCanUpgrade &&
      Boolean(input.row?.sandboxId) &&
      input.row?.status !== UPGRADING &&
      isNewerImage(update.latestVersion, update.currentVersion),
  }
}
