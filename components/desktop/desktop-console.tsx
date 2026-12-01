"use client"

import type { OrganizationAuthClient } from "@better-auth-ui/core/plugins/organization"
import { useAuth } from "@better-auth-ui/react"
import { useActiveOrganization } from "@better-auth-ui/react/plugins/organization"
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CreditCard,
  Eye,
  ExternalLink,
  History,
  Lock,
  LogOut,
  Monitor,
  MousePointerClick,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { OrganizationSwitcher } from "@/components/auth/organization/organization-switcher"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { authClient } from "@/lib/auth-client"
import { api } from "@/lib/eden"
import type {
  AuditLogDto,
  DesktopRecordDto,
  DesktopResponse,
  DesktopStatus,
  SnapshotDto,
  TeamDesktopsResponse,
} from "@/server/routes/desktop/model"

type DesktopConsoleProps = {
  initialData: DesktopResponse
  initialError?: string | null
  initialTeamDesktops?: TeamDesktopsResponse | null
  activeOrganizationId?: string | null
  user: {
    id: string
    name: string
    email: string
  }
}

type StreamState = "live" | "connecting" | "paused"

function readErrorMessage(error: unknown, fallback: string): string {
  if (!error || typeof error !== "object") return fallback
  const err = error as { value?: unknown; message?: unknown }
  if (err.value && typeof err.value === "object") {
    const val = err.value as { message?: unknown; error?: unknown }
    if (typeof val.message === "string" && val.message) return val.message
    if (typeof val.error === "string" && val.error) return val.error
  }
  if (typeof err.value === "string" && err.value) return err.value
  if (typeof err.message === "string" && err.message) return err.message
  return fallback
}

function statusDotClass(
  status: DesktopStatus,
  takeoverActive: boolean
): string {
  if (takeoverActive) return "bg-[#2B6CE6]"
  switch (status) {
    case "running":
      return "bg-emerald-500"
    case "starting":
      return "bg-amber-500 animate-pulse"
    case "paused":
      return "bg-sky-500"
    case "error":
      return "bg-red-500"
    default:
      return "bg-zinc-400"
  }
}

function auditBadgeClass(status: string): string {
  switch (status) {
    case "blocked":
      return "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300"
    case "error":
      return "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300"
    default:
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
  }
}

function streamDotClass(streamState: StreamState): string {
  switch (streamState) {
    case "live":
      return "bg-emerald-500 animate-pulse"
    case "connecting":
      return "bg-amber-500"
    default:
      return "bg-zinc-400"
  }
}

export function DesktopConsole({
  initialData,
  initialError = null,
  initialTeamDesktops = null,
  activeOrganizationId = null,
  user,
}: DesktopConsoleProps) {
  const router = useRouter()
  const { authClient: orgAuthClient } = useAuth<OrganizationAuthClient>()
  const { data: activeOrg } = useActiveOrganization(orgAuthClient)
  const resolvedOrgId =
    activeOrg !== undefined ? (activeOrg?.id ?? null) : activeOrganizationId

  const [data, setData] = useState<DesktopResponse>(initialData)
  const [teamDesktops, setTeamDesktops] = useState<TeamDesktopsResponse | null>(
    initialTeamDesktops
  )
  const [busyAction, setBusyAction] = useState<
    | "start"
    | "pause"
    | "terminate"
    | "refresh"
    | "takeover"
    | "share"
    | "snapshot-create"
    | `snapshot-restore:${string}`
    | `snapshot-delete:${string}`
    | null
  >(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError)
  const [snapshotName, setSnapshotName] = useState("")
  const [terminateDialogOpen, setTerminateDialogOpen] = useState(false)
  const [terminateConfirmText, setTerminateConfirmText] = useState("")
  const [mounted, setMounted] = useState(false)
  const [tabVisible, setTabVisible] = useState(true)
  const [streamState, setStreamState] = useState<StreamState>("connecting")

  const initialOrgMountRef = useRef(true)

  const desktop = data.desktop
  const status: DesktopStatus = desktop?.status ?? "stopped"
  const takeoverActive = desktop?.takeoverActive ?? false
  const isRunning = status === "running"
  const isOwnDesktop = data.owner.id === user.id
  const canPause = isOwnDesktop && isRunning && Boolean(desktop?.sandboxId)
  const canTerminate = isOwnDesktop && Boolean(desktop?.sandboxId)
  const isViewerHoldingTakeover =
    takeoverActive && desktop?.takeoverByUserId === user.id
  const billingHref =
    resolvedOrgId && teamDesktops
      ? "/organization/billing"
      : "/settings/billing"

  useEffect(() => {
    setMounted(true)
    const onVisibility = () => {
      setTabVisible(document.visibilityState === "visible")
    }
    onVisibility()
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [])

  // Keep team strip synced whenever the user switches organizations
  useEffect(() => {
    if (initialOrgMountRef.current) {
      initialOrgMountRef.current = false
      if (resolvedOrgId === activeOrganizationId) {
        return
      }
    }

    let cancelled = false

    async function syncOrganization() {
      if (!resolvedOrgId) {
        setTeamDesktops(null)
        if (!isOwnDesktop) {
          await loadMemberDesktop(user.id, null)
        }
        return
      }

      const res = await api.desktop.team.get({
        query: { organizationId: resolvedOrgId },
      })
      if (cancelled) return
      if (res.error || !res.data) {
        setTeamDesktops(null)
        return
      }
      setTeamDesktops(res.data as TeamDesktopsResponse)
    }

    void syncOrganization()
    return () => {
      cancelled = true
    }
  }, [resolvedOrgId])

  // Real-time SSE stream for audit log, desktop state, and snapshots
  useEffect(() => {
    if (!mounted || !desktop?.id || !tabVisible) {
      setStreamState("paused")
      return
    }

    const params = new URLSearchParams({ desktopId: desktop.id })
    if (resolvedOrgId) {
      params.set("organizationId", resolvedOrgId)
    }

    setStreamState("connecting")
    const eventSource = new EventSource(
      `/api/desktop/events?${params.toString()}`
    )

    eventSource.onopen = () => {
      setStreamState("live")
    }

    eventSource.onerror = () => {
      setStreamState("connecting")
    }

    const onSync = (event: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(event.data) as {
          desktop: DesktopRecordDto | null
          auditLogs: AuditLogDto[]
          snapshots: SnapshotDto[]
        }
        setData((prev) => {
          const nextDesktop = payload.desktop
          const nextReadOnly =
            prev.owner.id !== user.id &&
            !(
              nextDesktop?.takeoverActive &&
              nextDesktop.takeoverByUserId === user.id
            )
          return {
            ...prev,
            desktop: nextDesktop,
            auditLogs: payload.auditLogs,
            snapshots: payload.snapshots,
            readOnly: nextReadOnly,
          }
        })
        setStreamState("live")
      } catch {
        // Ignore malformed SSE payload
      }
    }

    const onAudit = (event: MessageEvent<string>) => {
      try {
        const entry = JSON.parse(event.data) as AuditLogDto
        setData((prev) => {
          if (prev.auditLogs.some((item) => item.id === entry.id)) {
            return prev
          }
          const nextAuditLogs = [entry, ...prev.auditLogs].slice(0, 50)
          const incrementCall =
            entry.actor === "agent" && entry.status !== "blocked" ? 1 : 0
          return {
            ...prev,
            auditLogs: nextAuditLogs,
            entitlement: {
              ...prev.entitlement,
              usage: {
                ...prev.entitlement.usage,
                mcpCallsToday:
                  prev.entitlement.usage.mcpCallsToday + incrementCall,
              },
            },
          }
        })
      } catch {
        // Ignore malformed SSE payload
      }
    }

    const onDesktop = (event: MessageEvent<string>) => {
      try {
        const nextDesktop = JSON.parse(event.data) as DesktopRecordDto
        setData((prev) => {
          const viewerHolding = Boolean(
            nextDesktop.takeoverActive &&
            nextDesktop.takeoverByUserId === user.id
          )
          return {
            ...prev,
            desktop: nextDesktop,
            readOnly: prev.owner.id !== user.id && !viewerHolding,
          }
        })
      } catch {
        // Ignore malformed SSE payload
      }
    }

    const onSnapshots = (event: MessageEvent<string>) => {
      try {
        const nextSnapshots = JSON.parse(event.data) as SnapshotDto[]
        setData((prev) => ({
          ...prev,
          snapshots: nextSnapshots,
          entitlement: {
            ...prev.entitlement,
            usage: {
              ...prev.entitlement.usage,
              snapshotCount: nextSnapshots.length,
            },
          },
        }))
      } catch {
        // Ignore malformed SSE payload
      }
    }

    eventSource.addEventListener("sync", onSync)
    eventSource.addEventListener("audit", onAudit)
    eventSource.addEventListener("desktop", onDesktop)
    eventSource.addEventListener("snapshots", onSnapshots)

    return () => {
      eventSource.removeEventListener("sync", onSync)
      eventSource.removeEventListener("audit", onAudit)
      eventSource.removeEventListener("desktop", onDesktop)
      eventSource.removeEventListener("snapshots", onSnapshots)
      eventSource.close()
    }
  }, [mounted, desktop?.id, tabVisible, resolvedOrgId, user.id])

  const formattedLastActive = !mounted
    ? "—"
    : !desktop?.lastActiveAt
      ? "never"
      : new Date(desktop.lastActiveAt).toLocaleString()

  async function refreshTeamDesktops(orgId = resolvedOrgId) {
    if (!orgId) return
    try {
      const res = await api.desktop.team.get({
        query: { organizationId: orgId },
      })
      if (!res.error && res.data) {
        setTeamDesktops(res.data as TeamDesktopsResponse)
      }
    } catch {
      // Keep cached team state on transient error
    }
  }

  async function loadMemberDesktop(
    memberUserId: string,
    orgId = resolvedOrgId
  ) {
    setBusyAction("refresh")
    setErrorMessage(null)
    try {
      if (memberUserId === user.id || !orgId) {
        const res = await api.desktop.get()
        if (res.error) {
          setErrorMessage(readErrorMessage(res.error, "Failed to load desktop"))
          return
        }
        const payload = res.data as DesktopResponse | null
        if (payload) setData(payload)
        window.history.replaceState(null, "", "/desktop")
      } else {
        const res = await api.desktop
          .team({ memberUserId })
          .get({ query: { organizationId: orgId } })
        if (res.error) {
          setErrorMessage(
            readErrorMessage(res.error, "Failed to load teammate desktop")
          )
          return
        }
        const payload = res.data as DesktopResponse | null
        if (payload) setData(payload)
        window.history.replaceState(
          null,
          "",
          `/desktop?member=${encodeURIComponent(memberUserId)}`
        )
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to switch desktop"
      )
    } finally {
      setBusyAction(null)
    }
  }

  async function refreshDesktop() {
    setBusyAction("refresh")
    setErrorMessage(null)
    try {
      const res =
        isOwnDesktop || !resolvedOrgId
          ? await api.desktop.get()
          : await api.desktop
              .team({ memberUserId: data.owner.id })
              .get({ query: { organizationId: resolvedOrgId } })
      if (res.error) {
        setErrorMessage(
          readErrorMessage(res.error, "Failed to refresh desktop")
        )
        return
      }
      const payload = res.data as DesktopResponse | null
      if (payload) {
        setData(payload)
      }
      await refreshTeamDesktops()
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to refresh desktop"
      )
    } finally {
      setBusyAction(null)
    }
  }

  async function startDesktop() {
    setBusyAction("start")
    setErrorMessage(null)
    try {
      const res = await api.desktop.start.post()
      if (res.error) {
        setErrorMessage(
          readErrorMessage(res.error, "Failed to start cloud desktop")
        )
        return
      }
      const payload = res.data as DesktopResponse | null
      if (payload) {
        setData(payload)
      }
      await refreshTeamDesktops()
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to start cloud desktop"
      )
    } finally {
      setBusyAction(null)
    }
  }

  async function pauseDesktop() {
    setBusyAction("pause")
    setErrorMessage(null)
    try {
      const res = await api.desktop.pause.post()
      if (res.error) {
        setErrorMessage(readErrorMessage(res.error, "Failed to pause desktop"))
        return
      }
      const payload = res.data as DesktopResponse | null
      if (payload) {
        setData(payload)
      }
      await refreshTeamDesktops()
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to pause desktop"
      )
    } finally {
      setBusyAction(null)
    }
  }

  async function terminateDesktop() {
    if (terminateConfirmText.trim() !== "TERMINATE") return
    setBusyAction("terminate")
    setErrorMessage(null)
    try {
      const res = await api.desktop.terminate.post()
      if (res.error) {
        setErrorMessage(
          readErrorMessage(res.error, "Failed to terminate desktop")
        )
        return
      }
      const payload = res.data as DesktopResponse | null
      if (payload) {
        setData(payload)
      }
      setTerminateDialogOpen(false)
      setTerminateConfirmText("")
      await refreshTeamDesktops()
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to terminate desktop"
      )
    } finally {
      setBusyAction(null)
    }
  }

  async function toggleTakeover() {
    setBusyAction("takeover")
    setErrorMessage(null)
    try {
      if (isOwnDesktop || !resolvedOrgId) {
        const res = await api.desktop.takeover.post({ active: !takeoverActive })
        if (res.error) {
          setErrorMessage(
            readErrorMessage(res.error, "Failed to update takeover lock")
          )
          return
        }
        const payload = res.data as DesktopResponse | null
        if (payload) setData(payload)
      } else {
        const nextActive = !isViewerHoldingTakeover
        const res = await api.desktop
          .team({ memberUserId: data.owner.id })
          .takeover.post(
            { active: nextActive },
            { query: { organizationId: resolvedOrgId } }
          )
        if (res.error) {
          setErrorMessage(
            readErrorMessage(res.error, "Failed to update team takeover lock")
          )
          return
        }
        const payload = res.data as DesktopResponse | null
        if (payload) setData(payload)
      }
      await refreshTeamDesktops()
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to update takeover lock"
      )
    } finally {
      setBusyAction(null)
    }
  }

  async function toggleSharing() {
    if (!isOwnDesktop) return
    setBusyAction("share")
    setErrorMessage(null)
    try {
      const nextShared = !(desktop?.sharedWithOrg ?? true)
      const res = await api.desktop.share.post({ sharedWithOrg: nextShared })
      if (res.error) {
        setErrorMessage(
          readErrorMessage(res.error, "Failed to update sharing setting")
        )
        return
      }
      const payload = res.data as DesktopResponse | null
      if (payload) setData(payload)
      await refreshTeamDesktops()
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to update sharing setting"
      )
    } finally {
      setBusyAction(null)
    }
  }

  async function createCheckpoint(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const clean = snapshotName.trim()
    if (!clean) return
    setBusyAction("snapshot-create")
    setErrorMessage(null)
    try {
      const res = await api.desktop.snapshots.post({
        name: clean,
        mode: "full",
      })
      if (res.error) {
        setErrorMessage(
          readErrorMessage(res.error, "Failed to save checkpoint snapshot")
        )
        return
      }
      const payload = res.data as DesktopResponse | null
      if (payload) {
        setData(payload)
        setSnapshotName("")
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to save checkpoint snapshot"
      )
    } finally {
      setBusyAction(null)
    }
  }

  async function restoreCheckpoint(snapshotId: string) {
    setBusyAction(`snapshot-restore:${snapshotId}`)
    setErrorMessage(null)
    try {
      const res = await api.desktop.snapshots({ snapshotId }).restore.post()
      if (res.error) {
        setErrorMessage(
          readErrorMessage(res.error, "Failed to restore checkpoint")
        )
        return
      }
      const payload = res.data as DesktopResponse | null
      if (payload) setData(payload)
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to restore checkpoint"
      )
    } finally {
      setBusyAction(null)
    }
  }

  async function deleteCheckpoint(snapshotId: string) {
    setBusyAction(`snapshot-delete:${snapshotId}`)
    setErrorMessage(null)
    try {
      const res = await api.desktop.snapshots({ snapshotId }).delete()
      if (res.error) {
        setErrorMessage(
          readErrorMessage(res.error, "Failed to delete checkpoint")
        )
        return
      }
      const payload = res.data as {
        deletedId: string
        snapshots: SnapshotDto[]
      } | null
      if (payload) {
        setData((prev) => ({
          ...prev,
          snapshots: payload.snapshots,
          entitlement: {
            ...prev.entitlement,
            usage: {
              ...prev.entitlement.usage,
              snapshotCount: payload.snapshots.length,
            },
          },
        }))
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to delete checkpoint"
      )
    } finally {
      setBusyAction(null)
    }
  }

  async function handleSignOut() {
    await authClient.signOut()
    router.push("/")
    router.refresh()
  }

  const takeoverLabel = takeoverActive
    ? desktop?.takeoverByName
      ? `human control (${desktop.takeoverByName})`
      : "human control"
    : status

  const atSnapshotLimit =
    data.snapshots.length >= data.entitlement.limits.maxSnapshots

  const callsUsageText =
    data.entitlement.limits.dailyMcpCallsLimit !== null
      ? `${data.entitlement.usage.mcpCallsToday}/${data.entitlement.limits.dailyMcpCallsLimit} calls`
      : "unlimited calls"

  return (
    <div className="min-h-svh bg-[#FAF9F5] text-[#161B22] dark:bg-[#12151B] dark:text-[#F2F1EC]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-12 border-b border-black/10 bg-[#FAF9F5]/90 backdrop-blur-md dark:border-white/10 dark:bg-[#12151B]/90">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-3 px-4 text-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Link
              href="/"
              className="font-semibold tracking-tight transition-opacity hover:opacity-75"
            >
              kompyutah
            </Link>
            <span className="text-black/20 dark:text-white/20">/</span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-2.5 py-0.5 font-mono text-[11px] dark:border-white/10 dark:bg-[#1A1F28]">
              <span
                className={`size-1.5 rounded-full ${statusDotClass(status, takeoverActive)}`}
              />
              <span className="max-w-44 truncate">{takeoverLabel}</span>
            </span>
            <div className="hidden sm:block">
              <OrganizationSwitcher className="h-8 py-1" />
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <Link
              href={billingHref}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-2.5 py-0.5 font-mono text-[11px] text-[#5C6776] transition-colors hover:border-black/25 hover:text-[#161B22] dark:border-white/10 dark:bg-[#1A1F28] dark:text-[#98A2B3] dark:hover:text-[#F2F1EC]"
            >
              <CreditCard className="size-3" aria-hidden />
              <span>
                {data.entitlement.planId} · {callsUsageText}
              </span>
            </Link>
            <Link
              href="/settings/organizations"
              className="inline-flex items-center gap-1 text-[#5C6776] transition-colors hover:text-[#161B22] dark:text-[#98A2B3] dark:hover:text-[#F2F1EC]"
            >
              <Users className="size-3.5" aria-hidden />
              <span className="hidden md:inline">teams</span>
            </Link>
            <Link
              href="/settings/account"
              className="inline-flex items-center gap-1 text-[#5C6776] transition-colors hover:text-[#161B22] dark:text-[#98A2B3] dark:hover:text-[#F2F1EC]"
            >
              <Settings className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">settings</span>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex cursor-pointer items-center gap-1 text-[#5C6776] transition-colors hover:text-[#161B22] dark:text-[#98A2B3] dark:hover:text-[#F2F1EC]"
            >
              <LogOut className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {!data.runtimeConfigured ? (
          <div className="mb-5 rounded-xl border border-amber-500/35 bg-amber-50/80 px-4 py-3 text-xs text-amber-950 dark:border-amber-400/30 dark:bg-amber-950/30 dark:text-amber-200">
            <span className="font-semibold">
              Cloud desktops are not set up yet.
            </span>{" "}
            Finish configuring your desktop service to launch your workspace.
            Your setup guide, activity log, and team controls are ready below.
          </div>
        ) : null}

        {/* Team Desktops Strip */}
        {teamDesktops ? (
          <section className="mb-5 overflow-hidden rounded-xl border border-black/12 bg-white shadow-sm dark:border-white/12 dark:bg-[#1A1F28]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 bg-[#F3F2EC] px-3.5 py-2 dark:border-white/10 dark:bg-[#212733]">
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <Users className="size-3.5 text-[#2B6CE6]" aria-hidden />
                <span className="font-semibold">
                  {teamDesktops.organization.name}
                </span>
                <span className="rounded border border-black/10 bg-white px-1.5 py-0.5 text-[10px] text-[#5C6776] dark:border-white/10 dark:bg-[#1A1F28] dark:text-[#98A2B3]">
                  {teamDesktops.orgEntitlement.planId === "team"
                    ? `team · ${teamDesktops.orgEntitlement.memberCount} seats`
                    : `free preview · ${teamDesktops.orgEntitlement.memberCount}/${teamDesktops.orgEntitlement.seatsLimit} seats`}
                </span>
              </div>

              <div className="flex items-center gap-2 font-mono text-[11px]">
                {isOwnDesktop ? (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={toggleSharing}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-black/12 bg-white px-2.5 py-0.5 text-[11px] transition-colors hover:bg-black/5 disabled:opacity-50 dark:border-white/12 dark:bg-[#1A1F28] dark:hover:bg-white/5"
                  >
                    {(desktop?.sharedWithOrg ?? true) ? (
                      <>
                        <Eye className="size-3 text-emerald-500" aria-hidden />
                        <span>shared with team</span>
                      </>
                    ) : (
                      <>
                        <Lock className="size-3 text-amber-500" aria-hidden />
                        <span>private</span>
                      </>
                    )}
                  </button>
                ) : null}
                <Link
                  href="/organization/people"
                  className="text-[#5C6776] underline decoration-black/20 underline-offset-2 hover:text-[#161B22] dark:text-[#98A2B3] dark:hover:text-[#F2F1EC]"
                >
                  manage team
                </Link>
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto px-3.5 py-2.5">
              {teamDesktops.members.map((memberItem) => {
                const selected = memberItem.userId === data.owner.id
                const isSelf = memberItem.userId === user.id
                return (
                  <button
                    key={memberItem.userId}
                    type="button"
                    disabled={!memberItem.canView || busyAction !== null}
                    onClick={() => loadMemberDesktop(memberItem.userId)}
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                      selected
                        ? "border-[#2B6CE6] bg-[#2B6CE6]/10 text-[#1D4ED8] dark:text-[#93C5FD]"
                        : "border-black/10 bg-[#FAF9F5] hover:border-black/25 dark:border-white/10 dark:bg-[#12151B] dark:hover:border-white/25"
                    }`}
                  >
                    <span
                      className={`size-1.5 rounded-full ${statusDotClass(memberItem.status, memberItem.takeoverActive)}`}
                    />
                    <span>
                      {memberItem.name}
                      {isSelf ? " (you)" : ""}
                    </span>
                    <span className="text-[10px] text-[#5C6776] dark:text-[#98A2B3]">
                      {memberItem.role}
                    </span>
                    {!memberItem.canView ? (
                      <Lock className="size-2.5" aria-hidden />
                    ) : null}
                  </button>
                )
              })}
            </div>
          </section>
        ) : null}

        {/* Teammate Watch Banner */}
        {!isOwnDesktop ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/35 bg-sky-50/80 px-4 py-3 text-xs text-sky-950 dark:border-sky-400/30 dark:bg-sky-950/30 dark:text-sky-100">
            <div className="flex items-center gap-2">
              <Eye className="size-4 shrink-0 text-sky-600" aria-hidden />
              <span>
                <strong>Watching {data.owner.name}&apos;s desktop</strong> —{" "}
                {data.readOnly
                  ? "watching in view-only mode."
                  : "you hold active takeover control."}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {(data.viewerRole === "owner" || data.viewerRole === "admin") &&
              !data.canTakeover ? (
                <Link
                  href="/organization/billing"
                  className="font-mono text-[11px] underline underline-offset-2"
                >
                  upgrade to Team ($39/seat/mo) for shared handoff →
                </Link>
              ) : null}
              <button
                type="button"
                onClick={() => loadMemberDesktop(user.id)}
                className="cursor-pointer rounded-full border border-sky-600/30 bg-white px-3 py-1 font-mono text-[11px] font-medium text-sky-900 hover:bg-sky-100 dark:bg-[#1A1F28] dark:text-sky-100"
              >
                back to my desktop
              </button>
            </div>
          </div>
        ) : null}

        {takeoverActive ? (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-[#2B6CE6]/40 bg-[#2B6CE6]/10 px-4 py-3 text-xs text-[#1D4ED8] dark:text-[#93C5FD]">
            <ShieldAlert className="size-4 shrink-0" aria-hidden />
            <span>
              <strong>
                Human takeover active
                {desktop?.takeoverByName ? ` (${desktop.takeoverByName})` : ""}
              </strong>{" "}
              — your assistant is paused from making changes until you hand
              control back.
            </span>
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-500/35 bg-red-50/80 px-4 py-3 text-xs text-red-900 dark:border-red-400/30 dark:bg-red-950/30 dark:text-red-200"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Primary Desktop Frame */}
          <section className="lg:col-span-8">
            <div className="overflow-hidden rounded-xl border border-black/12 bg-white shadow-sm dark:border-white/12 dark:bg-[#1A1F28]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 bg-[#F3F2EC] px-3.5 py-2.5 dark:border-white/10 dark:bg-[#212733]">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-[#ff5f57]" />
                    <span className="size-2.5 rounded-full bg-[#febc2e]" />
                    <span className="size-2.5 rounded-full bg-[#28c840]" />
                  </div>
                  <span className="font-mono text-[11px] text-[#5C6776] dark:text-[#98A2B3]">
                    {data.owner.name.toLowerCase().replace(/\s+/g, "-")}&apos;s
                    desktop{data.readOnly ? " · view-only" : ""}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isOwnDesktop || data.canTakeover ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      aria-pressed={
                        isOwnDesktop ? takeoverActive : isViewerHoldingTakeover
                      }
                      onClick={toggleTakeover}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-medium transition-colors disabled:opacity-45 ${
                        (
                          isOwnDesktop
                            ? takeoverActive
                            : isViewerHoldingTakeover
                        )
                          ? "border-[#2B6CE6] bg-[#2B6CE6] text-white"
                          : "border-black/15 bg-white text-[#161B22] hover:bg-black/5 dark:border-white/15 dark:bg-[#1A1F28] dark:text-[#F2F1EC] dark:hover:bg-white/5"
                      }`}
                    >
                      <MousePointerClick className="size-3" aria-hidden />
                      <span>
                        {busyAction === "takeover"
                          ? "updating..."
                          : isOwnDesktop
                            ? takeoverActive
                              ? "release control"
                              : "take over"
                            : isViewerHoldingTakeover
                              ? "release handoff"
                              : "take over handoff"}
                      </span>
                    </button>
                  ) : null}

                  {isOwnDesktop ? (
                    <>
                      <button
                        type="button"
                        disabled={busyAction !== null || isRunning}
                        onClick={startDesktop}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#2B6CE6] px-3 py-1 font-mono text-[11px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Play className="size-3" aria-hidden />
                        <span>
                          {busyAction === "start"
                            ? "starting..."
                            : status === "paused"
                              ? "resume"
                              : "start desktop"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={busyAction !== null || !canPause}
                        onClick={pauseDesktop}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-black/15 bg-white px-3 py-1 font-mono text-[11px] font-medium transition-colors hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-45 dark:border-white/15 dark:bg-[#1A1F28] dark:hover:bg-white/5"
                      >
                        <Pause className="size-3" aria-hidden />
                        <span>
                          {busyAction === "pause" ? "pausing..." : "pause"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={busyAction !== null || !canTerminate}
                        onClick={() => {
                          setTerminateConfirmText("")
                          setTerminateDialogOpen(true)
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-red-500/35 bg-white px-3 py-1 font-mono text-[11px] font-medium text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-red-400/35 dark:bg-[#1A1F28] dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="size-3" aria-hidden />
                        <span>
                          {busyAction === "terminate"
                            ? "terminating..."
                            : "terminate"}
                        </span>
                      </button>
                    </>
                  ) : null}

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={refreshDesktop}
                    title="Refresh desktop status"
                    aria-label="Refresh desktop status"
                    className="inline-flex cursor-pointer items-center justify-center rounded-full border border-black/15 bg-white p-1.5 transition-colors hover:bg-black/5 disabled:opacity-45 dark:border-white/15 dark:bg-[#1A1F28] dark:hover:bg-white/5"
                  >
                    <RefreshCw
                      className={`size-3 ${busyAction === "refresh" ? "animate-spin" : ""}`}
                      aria-hidden
                    />
                  </button>

                  {isRunning && desktop?.vncUrl ? (
                    <a
                      href={desktop.vncUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-black/15 bg-white px-2.5 py-1 font-mono text-[11px] transition-colors hover:bg-black/5 dark:border-white/15 dark:bg-[#1A1F28] dark:hover:bg-white/5"
                    >
                      <span>pop out</span>
                      <ExternalLink className="size-3" aria-hidden />
                    </a>
                  ) : null}
                </div>
              </div>

              {isRunning && desktop?.vncUrl ? (
                <iframe
                  src={desktop.vncUrl}
                  title="Kompyutah Cloud Desktop"
                  allow="clipboard-read; clipboard-write"
                  className="h-[560px] w-full border-0 bg-black"
                />
              ) : (
                <div className="flex h-[460px] flex-col items-center justify-center px-6 text-center">
                  <div className="mb-4 flex size-12 items-center justify-center rounded-xl border border-black/10 bg-[#F3F2EC] dark:border-white/10 dark:bg-[#212733]">
                    <Monitor className="size-6 text-[#2B6CE6]" aria-hidden />
                  </div>

                  <h1 className="text-lg font-semibold tracking-tight">
                    {status === "paused"
                      ? `${isOwnDesktop ? "your" : `${data.owner.name}'s`} desktop is paused`
                      : status === "error"
                        ? "desktop encountered an error"
                        : isRunning
                          ? "desktop is running"
                          : isOwnDesktop
                            ? "your persistent desktop is ready"
                            : `${data.owner.name}'s desktop is stopped`}
                  </h1>

                  <p className="mt-1.5 max-w-md text-sm text-[#5C6776] dark:text-[#98A2B3]">
                    {status === "paused"
                      ? "Your files, open tabs, and saved logins are kept right where you left them."
                      : isRunning
                        ? "Your desktop is running, but the live screen isn't ready yet. Try refreshing in a moment."
                        : isOwnDesktop
                          ? "Launch a dedicated cloud desktop for your AI assistant and watch every step live."
                          : "Wait for this teammate to start their desktop to watch their screen live."}
                  </p>

                  {isOwnDesktop && !isRunning ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={startDesktop}
                      className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#2B6CE6] px-5 py-2 text-sm font-medium text-white shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Play className="size-3.5" aria-hidden />
                      <span>
                        {busyAction === "start"
                          ? "starting desktop..."
                          : status === "paused"
                            ? "resume desktop"
                            : "start desktop"}
                      </span>
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          </section>

          {/* Right Sidebar: Assistant Guide, Desktop & Plan Details, Checkpoints & Activity Log */}
          <aside className="space-y-5 lg:col-span-4">
            {isOwnDesktop ? (
              <div className="overflow-hidden rounded-xl border border-black/12 bg-white shadow-sm dark:border-white/12 dark:bg-[#1A1F28]">
                <div className="flex items-center justify-between border-b border-black/10 bg-[#F3F2EC] px-3.5 py-2 dark:border-white/10 dark:bg-[#212733]">
                  <span className="font-mono text-[11px] font-medium">
                    connect your assistant
                  </span>
                </div>

                <div className="space-y-3 p-3.5">
                  <p className="text-xs leading-relaxed text-[#5C6776] dark:text-[#98A2B3]">
                    Use this desktop with Claude, ChatGPT, Cursor, Gemini, Grok,
                    and other AI tools. Follow our quick setup guide to connect
                    — no API keys needed.
                  </p>
                  <Link
                    href="/docs"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2B6CE6] px-3.5 py-2 font-mono text-[11px] font-medium text-white transition-opacity hover:opacity-90"
                  >
                    <span>Read setup guide</span>
                    <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                </div>
              </div>
            ) : null}

            <div className="overflow-hidden rounded-xl border border-black/12 bg-white shadow-sm dark:border-white/12 dark:bg-[#1A1F28]">
              <div className="flex items-center justify-between border-b border-black/10 bg-[#F3F2EC] px-3.5 py-2 font-mono text-[11px] font-medium dark:border-white/10 dark:bg-[#212733]">
                <span>desktop &amp; plan</span>
                <Link
                  href={billingHref}
                  className="text-[#2B6CE6] hover:underline"
                >
                  {data.entitlement.planId === "free" ? "upgrade" : "billing"}
                </Link>
              </div>
              <dl className="divide-y divide-black/8 px-3.5 font-mono text-xs dark:divide-white/8">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#5C6776] dark:text-[#98A2B3]">plan</dt>
                  <dd className="font-medium">
                    {data.entitlement.planName.toLowerCase()}
                    {data.entitlement.subscriptionStatus === "trialing"
                      ? " (trial)"
                      : ""}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#5C6776] dark:text-[#98A2B3]">
                    actions today
                  </dt>
                  <dd className="tabular-nums">
                    {data.entitlement.limits.dailyMcpCallsLimit !== null
                      ? `${data.entitlement.usage.mcpCallsToday} / ${data.entitlement.limits.dailyMcpCallsLimit}`
                      : `${data.entitlement.usage.mcpCallsToday} · unlimited`}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#5C6776] dark:text-[#98A2B3]">status</dt>
                  <dd className="font-medium">{status}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#5C6776] dark:text-[#98A2B3]">
                    control
                  </dt>
                  <dd className="font-medium">
                    {takeoverActive
                      ? `human (${desktop?.takeoverByName ?? "owner"})`
                      : "assistant active"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#5C6776] dark:text-[#98A2B3]">
                    last active
                  </dt>
                  <dd className="text-right">{formattedLastActive}</dd>
                </div>
              </dl>
            </div>

            {/* Checkpoints / Snapshots */}
            <div className="overflow-hidden rounded-xl border border-black/12 bg-white shadow-sm dark:border-white/12 dark:bg-[#1A1F28]">
              <div className="flex items-center justify-between border-b border-black/10 bg-[#F3F2EC] px-3.5 py-2 font-mono text-[11px] font-medium dark:border-white/10 dark:bg-[#212733]">
                <span className="inline-flex items-center gap-1.5">
                  <Camera className="size-3" aria-hidden />
                  <span>checkpoints</span>
                </span>
                <span className="text-[#5C6776] tabular-nums dark:text-[#98A2B3]">
                  {data.snapshots.length} /{" "}
                  {data.entitlement.limits.maxSnapshots}
                </span>
              </div>

              {isOwnDesktop ? (
                <form
                  onSubmit={createCheckpoint}
                  className="flex items-center gap-2 border-b border-black/8 px-3.5 py-2.5 dark:border-white/8"
                >
                  <input
                    type="text"
                    value={snapshotName}
                    onChange={(event) => setSnapshotName(event.target.value)}
                    placeholder="before risky run"
                    maxLength={80}
                    disabled={
                      !isRunning || atSnapshotLimit || busyAction !== null
                    }
                    className="min-w-0 flex-1 rounded-md border border-black/12 bg-[#FAF9F5] px-2.5 py-1 font-mono text-[11px] outline-none focus:border-[#2B6CE6] disabled:opacity-50 dark:border-white/12 dark:bg-[#12151B]"
                  />
                  <button
                    type="submit"
                    disabled={
                      !isRunning ||
                      atSnapshotLimit ||
                      !snapshotName.trim() ||
                      busyAction !== null
                    }
                    className="cursor-pointer rounded-md bg-[#2B6CE6] px-2.5 py-1 font-mono text-[11px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {busyAction === "snapshot-create" ? "saving..." : "save"}
                  </button>
                </form>
              ) : null}

              {isOwnDesktop && atSnapshotLimit ? (
                <div className="border-b border-black/8 bg-amber-50/70 px-3.5 py-2 font-mono text-[10px] text-amber-900 dark:border-white/8 dark:bg-amber-950/30 dark:text-amber-200">
                  Limit reached on {data.entitlement.planName}.{" "}
                  <Link href={billingHref} className="underline">
                    Upgrade for more checkpoints →
                  </Link>
                </div>
              ) : null}

              {data.snapshots.length === 0 ? (
                <p className="p-3.5 font-mono text-[11px] text-[#5C6776] dark:text-[#98A2B3]">
                  {isRunning
                    ? "Save a checkpoint before big tasks so you can roll back your desktop anytime."
                    : "Start your desktop to save a checkpoint."}
                </p>
              ) : (
                <ul className="max-h-56 divide-y divide-black/8 overflow-y-auto px-3.5 dark:divide-white/8">
                  {data.snapshots.map((snap) => (
                    <li key={snap.id} className="py-2.5 font-mono text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-[#161B22] dark:text-[#F2F1EC]">
                          {snap.name}
                        </span>
                        <span className="rounded border border-black/10 bg-[#FAF9F5] px-1.5 py-0.5 text-[10px] text-[#5C6776] dark:border-white/10 dark:bg-[#12151B] dark:text-[#98A2B3]">
                          {snap.mode}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-[#5C6776] dark:text-[#98A2B3]">
                        <span>
                          {mounted
                            ? new Date(snap.createdAt).toLocaleString()
                            : "—"}
                        </span>
                        {isOwnDesktop ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => restoreCheckpoint(snap.id)}
                              className="inline-flex cursor-pointer items-center gap-1 text-[#2B6CE6] hover:underline disabled:opacity-45"
                            >
                              <RotateCcw className="size-2.5" aria-hidden />
                              <span>
                                {busyAction === `snapshot-restore:${snap.id}`
                                  ? "restoring..."
                                  : "restore"}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => deleteCheckpoint(snap.id)}
                              aria-label={`Delete snapshot ${snap.name}`}
                              className="inline-flex cursor-pointer items-center text-red-600 hover:opacity-75 disabled:opacity-45 dark:text-red-400"
                            >
                              <Trash2 className="size-3" aria-hidden />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Real-time Activity Log */}
            <div className="overflow-hidden rounded-xl border border-black/12 bg-white shadow-sm dark:border-white/12 dark:bg-[#1A1F28]">
              <div className="flex items-center justify-between border-b border-black/10 bg-[#F3F2EC] px-3.5 py-2 font-mono text-[11px] font-medium dark:border-white/10 dark:bg-[#212733]">
                <span className="inline-flex items-center gap-1.5">
                  <History className="size-3" aria-hidden />
                  <span>activity log</span>
                </span>
                <div className="flex items-center gap-2 text-[#5C6776] dark:text-[#98A2B3]">
                  <span className="inline-flex items-center gap-1 text-[10px]">
                    <span
                      className={`size-1.5 rounded-full ${streamDotClass(streamState)}`}
                    />
                    <span>{streamState}</span>
                  </span>
                  <span className="tabular-nums">{data.auditLogs.length}</span>
                </div>
              </div>

              {data.auditLogs.length === 0 ? (
                <p className="p-3.5 font-mono text-[11px] text-[#5C6776] dark:text-[#98A2B3]">
                  No activity yet. Start your desktop or connect an AI assistant
                  to see actions here.
                </p>
              ) : (
                <ul className="max-h-72 divide-y divide-black/8 overflow-y-auto px-3.5 dark:divide-white/8">
                  {data.auditLogs.map((entry) => (
                    <AuditRowItem
                      key={entry.id}
                      entry={entry}
                      mounted={mounted}
                    />
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      </main>

      <AlertDialog
        open={terminateDialogOpen}
        onOpenChange={(open) => {
          if (busyAction === "terminate") return
          setTerminateDialogOpen(open)
          if (!open) setTerminateConfirmText("")
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-red-500/12 text-red-600 dark:bg-red-500/15 dark:text-red-400">
              <AlertTriangle aria-hidden />
            </AlertDialogMedia>
            <AlertDialogTitle>Terminate cloud desktop?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes your current desktop and clears all
              unsaved files, open apps, and browser sessions. Saved checkpoints
              remain intact; clicking <strong>start desktop</strong> afterward
              creates a fresh desktop.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-1.5">
            <label
              htmlFor="terminate-confirm-input"
              className="block font-mono text-[11px] text-muted-foreground"
            >
              Type <strong className="text-foreground">TERMINATE</strong> to
              confirm
            </label>
            <input
              id="terminate-confirm-input"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={terminateConfirmText}
              onChange={(event) => setTerminateConfirmText(event.target.value)}
              placeholder="Type TERMINATE to confirm"
              disabled={busyAction === "terminate"}
              className="w-full rounded-md border border-red-500/35 bg-[#FAF9F5] px-2.5 py-1.5 font-mono text-xs outline-none focus:border-red-600 disabled:opacity-50 dark:border-red-400/35 dark:bg-[#12151B]"
            />
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={busyAction === "terminate"}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={
                terminateConfirmText.trim() !== "TERMINATE" ||
                busyAction !== null
              }
              onClick={terminateDesktop}
            >
              {busyAction === "terminate"
                ? "Terminating..."
                : "Terminate desktop"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function AuditRowItem({
  entry,
  mounted,
}: {
  entry: AuditLogDto
  mounted: boolean
}) {
  const timeLabel = mounted
    ? new Date(entry.createdAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "--:--:--"

  return (
    <li className="py-2.5 font-mono text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-[#161B22] dark:text-[#F2F1EC]">
          {entry.actor}.{entry.tool}
        </span>
        <div className="flex items-center gap-1.5">
          <span
            className={`rounded border px-1.5 py-0.5 text-[10px] ${auditBadgeClass(entry.status)}`}
          >
            {entry.status}
          </span>
          <span className="text-[10px] text-[#5C6776] tabular-nums dark:text-[#98A2B3]">
            {timeLabel}
          </span>
        </div>
      </div>
      <p className="mt-0.5 truncate text-[#5C6776] dark:text-[#98A2B3]">
        {entry.summary}
      </p>
    </li>
  )
}
