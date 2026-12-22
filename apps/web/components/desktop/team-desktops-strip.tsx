"use client"

import { Eye, Lock } from "lucide-react"
import Link from "next/link"
import { memo } from "react"

import type {
  DesktopStatus,
  TeamDesktopsResponse,
} from "@/server/routes/desktop/model"

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)]"
const paperPill = `btn-paper inline-flex min-h-9 items-center gap-1.5 px-2.5 py-1 font-mono text-[11px] font-medium disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`

function statusDotClass(
  status: DesktopStatus,
  takeoverActive: boolean
): string {
  if (takeoverActive) return "bg-[var(--accent-cobalt)]"
  switch (status) {
    case "running":
      return "bg-[#28c840]"
    case "starting":
      return "bg-[var(--accent-sky)]"
    case "error":
      return "bg-[var(--accent-crimson)]"
    default:
      return "bg-[var(--fg-muted)]"
  }
}

type TeamDesktopsStripProps = {
  teamDesktops: TeamDesktopsResponse
  ownerId: string
  userId: string
  isOwnDesktop: boolean
  sharedWithOrg: boolean
  busy: boolean
  onToggleSharing: () => void
  onSelectMember: (memberUserId: string) => void
}

export const TeamDesktopsStrip = memo(function TeamDesktopsStrip({
  teamDesktops,
  ownerId,
  userId,
  isOwnDesktop,
  sharedWithOrg,
  busy,
  onToggleSharing,
  onSelectMember,
}: TeamDesktopsStripProps) {
  return (
    <section className="os-window mb-5 overflow-hidden">
      <div className="os-titlebar flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2 font-mono text-[11px]">
          <span className="truncate font-medium text-[var(--fg-ink)]">
            {teamDesktops.organization.name}
          </span>
          <span className="hidden text-[var(--fg-muted)] sm:inline">
            {teamDesktops.orgEntitlement.planId === "team"
              ? `team · ${teamDesktops.orgEntitlement.memberCount} seats`
              : `free preview · ${teamDesktops.orgEntitlement.memberCount}/${teamDesktops.orgEntitlement.seatsLimit} seats`}
          </span>
        </div>

        <div className="flex w-full shrink-0 items-center justify-end gap-2 font-mono text-[11px] sm:w-auto">
          {isOwnDesktop ? (
            <button
              type="button"
              disabled={busy}
              onClick={onToggleSharing}
              aria-label={sharedWithOrg ? "shared with team" : "private"}
              className={paperPill}
            >
              {sharedWithOrg ? (
                <>
                  <Eye className="size-3 text-[#28c840]" aria-hidden />
                  <span className="hidden sm:inline">shared with team</span>
                </>
              ) : (
                <>
                  <Lock className="size-3" aria-hidden />
                  <span className="hidden sm:inline">private</span>
                </>
              )}
            </button>
          ) : null}
          <Link
            href="/organization/people"
            className={`shrink-0 font-mono text-[11px] text-[var(--accent-cobalt)] underline-offset-4 hover:underline ${focusRing}`}
          >
            manage team
          </Link>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto px-3.5 py-2.5">
        {teamDesktops.members.map((memberItem) => {
          const selected = memberItem.userId === ownerId
          const isSelf = memberItem.userId === userId
          return (
            <button
              key={memberItem.userId}
              type="button"
              disabled={!memberItem.canView || busy}
              onClick={() => onSelectMember(memberItem.userId)}
              className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${focusRing} ${
                selected
                  ? "border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)]/10 text-[var(--fg-ink)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--fg-ink)] hover:border-[var(--fg-muted)]"
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${statusDotClass(memberItem.status, memberItem.takeoverActive)}`}
              />
              <span>
                {memberItem.name}
                {isSelf ? " (you)" : ""}
              </span>
              <span className="text-[10px] text-[var(--fg-muted)]">
                {memberItem.role}
              </span>
              {memberItem.takeoverActive ? (
                <Lock
                  className="size-2.5 text-[var(--accent-cobalt)]"
                  aria-hidden
                />
              ) : null}
              {!memberItem.canView ? (
                <Lock className="size-2.5" aria-hidden />
              ) : null}
            </button>
          )
        })}
      </div>
    </section>
  )
})
