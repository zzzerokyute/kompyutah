"use client"

import type { OrganizationAuthClient } from "@better-auth-ui/core/plugins/organization"
import { useAuth } from "@better-auth-ui/react"
import { useActiveOrganization } from "@better-auth-ui/react/plugins/organization"
import {
  Check,
  Copy,
  Eye,
  ChevronRight,
  ExternalLink,
  Lock,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { OrganizationSwitcher } from "@/components/auth/organization/organization-switcher"
import { DesktopControlBar } from "@/components/desktop/desktop-control-bar"
import { HandoffBanner } from "@/components/desktop/handoff-banner"
import { Toaster } from "@/components/ui/sonner"
import { InkToggle, usePaperInk } from "@/components/ink-toggle"
import {
  ProductHeader,
  productIconButton,
  productNavLink,
} from "@/components/product-header"

import { authClient } from "@/lib/auth-client"
import { realtimePublicOrigin } from "@kompyutah/desktop"
import {
  SETTINGS_BILLING_ENABLED,
  settingsBillingPath,
} from "@/lib/settings-billing"
import { api } from "@/lib/eden"
import {
  applySyncEntitlementUsage,
  desktopStartDisabled,
  desktopStreamShouldConnect,
  nextVncFrameSrc,
  setVncFrameViewOnly,
  shouldRefetchAfterUtcMidnight,
  utcDayKey,
} from "@/lib/desktop-console"
import {
  agentResumedNotice,
  canSettleHandoff,
  handoffAlert,
  handoffDocumentTitle,
  handoffState,
  presentHandoffAudit,
} from "@/lib/handoff"
import { toast } from "sonner"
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

function auditStatusClass(status: string): string {
  switch (status) {
    case "blocked":
      return "text-[var(--accent-pen)]"
    case "error":
      return "text-[var(--accent-crimson)]"
    default:
      return "text-[var(--fg-muted)]"
  }
}

function streamDotClass(streamState: StreamState): string {
  switch (streamState) {
    case "live":
      return "bg-[#28c840] motion-safe:animate-pulse"
    case "connecting":
      return "bg-[var(--accent-sky)]"
    default:
      return "bg-[var(--fg-muted)]"
  }
}

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)]"
const AUDIT_PREVIEW = 3
const SNAPSHOT_PREVIEW = 1
// shortcut: opening "earlier" dumps the rest of the tape on the page, cap it if tapes regularly pass ~20
const paperPill = `btn-paper inline-flex min-h-9 items-center gap-1.5 px-2.5 py-1 font-mono text-[11px] font-medium disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`

export function DesktopConsole({
  initialData,
  initialError = null,
  initialTeamDesktops = null,
  activeOrganizationId = null,
  user,
}: DesktopConsoleProps) {
  const router = useRouter()
  const { dataInk } = usePaperInk()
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
    | "handoff"
    | "share"
    | "snapshot-create"
    | `snapshot-restore:${string}`
    | `snapshot-delete:${string}`
    | null
  >(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError)
  const [copiedMcp, setCopiedMcp] = useState(false)
  const [snapshotName, setSnapshotName] = useState("")
  const [terminateDialogOpen, setTerminateDialogOpen] = useState(false)
  const [terminateConfirmText, setTerminateConfirmText] = useState("")
  const [mounted, setMounted] = useState(false)
  const [runtimeNoteDismissed, setRuntimeNoteDismissed] = useState(false)
  const [streamState, setStreamState] = useState<StreamState>("connecting")
  const [declineNote, setDeclineNote] = useState("")
  const [alertPermission, setAlertPermission] = useState<
    NotificationPermission | "unsupported"
  >("unsupported")
  const vncFrameRef = useRef<HTMLIFrameElement>(null)
  const refreshDesktopRef = useRef<() => Promise<void>>(async () => {})
  const focusVncRef = useRef(false)
  const handoffRef = useRef(handoffState(initialData.pendingHelp))
  const titleBaseRef = useRef("kompyutah")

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
  const vncViewOnly = !isViewerHoldingTakeover
  const vncViewOnlyRef = useRef(vncViewOnly)
  vncViewOnlyRef.current = vncViewOnly
  const vncUrl = isRunning ? (desktop?.vncUrl ?? null) : null
  const [vncFrameSrc, setVncFrameSrc] = useState(vncUrl)
  const nextFrameSrc = nextVncFrameSrc({
    current: vncFrameSrc,
    next: vncUrl,
    pageOrigin: typeof window === "undefined" ? "" : window.location.origin,
  })
  if (nextFrameSrc !== vncFrameSrc) setVncFrameSrc(nextFrameSrc)
  const billingHref =
    resolvedOrgId && teamDesktops
      ? "/organization/billing"
      : SETTINGS_BILLING_ENABLED
        ? settingsBillingPath
        : null

  useEffect(() => {
    setMounted(true)
    try {
      if (sessionStorage.getItem("kompyutah.runtime-note") === "1") {
        setRuntimeNoteDismissed(true)
      }
    } catch {
      // Private mode can block storage. The note stays dismissible for this view.
    }
    titleBaseRef.current = document.title || "kompyutah"
    if (typeof Notification === "undefined") {
      setAlertPermission("unsupported")
    } else {
      setAlertPermission(Notification.permission)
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

  const handoff = handoffState(data.pendingHelp)
  const handoffOpen = handoff.phase === "open"
  const handoffKey = handoffOpen ? handoff.notice.id : "idle"

  useEffect(() => {
    const next = handoffState(data.pendingHelp)
    const previous = handoffRef.current
    const resumed = agentResumedNotice({
      queueBecameEmpty: previous.phase === "open" && next.phase === "idle",
      takeoverActive,
      takeoverByName: desktop?.takeoverByName ?? null,
    })
    if (resumed) toast(resumed)
    const alert = handoffAlert({
      previous,
      next,
      tabHidden:
        typeof document !== "undefined" &&
        document.visibilityState === "hidden",
      permission:
        typeof Notification === "undefined"
          ? "denied"
          : Notification.permission,
    })
    if (alert) {
      new Notification(alert.title, { body: alert.body })
    }
    handoffRef.current = next
    document.title = handoffDocumentTitle(
      next.phase === "open",
      titleBaseRef.current
    )
  }, [handoffKey, data.pendingHelp, takeoverActive, desktop?.takeoverByName])

  useEffect(() => {
    const frame = vncFrameRef.current
    if (frame) setVncFrameViewOnly(frame, vncViewOnly)
  }, [vncViewOnly, vncFrameSrc])

  function onVncFrameLoad(event: React.SyntheticEvent<HTMLIFrameElement>) {
    const frame = event.currentTarget
    const root = frame.contentDocument?.documentElement
    if (!root) return
    const apply = () => setVncFrameViewOnly(frame, vncViewOnlyRef.current)
    apply()
    // noVNC reads view_only from the URL when it connects, so a toggle made
    // before then is applied again once the page reports a connection.
    new MutationObserver(() => {
      if (root.classList.contains("noVNC_connected")) apply()
    }).observe(root, { attributes: true, attributeFilter: ["class"] })
  }

  useEffect(() => {
    if (!focusVncRef.current || data.readOnly) return
    focusVncRef.current = false
    const frame = vncFrameRef.current
    frame?.focus()
    try {
      frame?.contentWindow?.focus()
      frame?.contentDocument?.querySelector("canvas")?.focus()
    } catch {
      // A cross-origin stream still receives focus on the iframe element.
    }
  }, [data.readOnly])

  useEffect(() => {
    let fetchedDay = utcDayKey(new Date())
    const timer = setInterval(() => {
      const now = new Date()
      if (!shouldRefetchAfterUtcMidnight({ fetchedDay, now })) return
      fetchedDay = utcDayKey(now)
      void refreshDesktopRef.current()
    }, 30_000)
    return () => clearInterval(timer)
  }, [])

  // Real-time SSE stream for audit log, desktop state, and snapshots
  useEffect(() => {
    const desktopId = desktop?.id
    if (!desktopStreamShouldConnect({ mounted, desktopId }) || !desktopId) {
      setStreamState("paused")
      return
    }

    const params = new URLSearchParams({ desktopId })
    if (resolvedOrgId) {
      params.set("organizationId", resolvedOrgId)
    }

    setStreamState("connecting")
    const eventSource = new EventSource(
      `${realtimePublicOrigin()}/api/desktop/events?${params.toString()}`,
      { withCredentials: true }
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
          pendingHelp?: DesktopResponse["pendingHelp"]
          entitlement?: {
            usage: DesktopResponse["entitlement"]["usage"]
          }
        }
        setData((prev) => {
          const nextDesktop = payload.desktop
          const viewerHolding = Boolean(
            nextDesktop?.takeoverActive &&
            nextDesktop.takeoverByUserId === user.id
          )
          const nextReadOnly = !viewerHolding
          return {
            ...prev,
            desktop: nextDesktop,
            auditLogs: payload.auditLogs,
            snapshots: payload.snapshots,
            pendingHelp: payload.pendingHelp ?? prev.pendingHelp,
            readOnly: nextReadOnly,
            entitlement: {
              ...prev.entitlement,
              usage: applySyncEntitlementUsage(prev.entitlement.usage, payload),
            },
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
            readOnly: !viewerHolding,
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

    const onHelp = (event: MessageEvent<string>) => {
      try {
        const pending = JSON.parse(event.data) as DesktopResponse["pendingHelp"]
        if (!Array.isArray(pending)) return
        setData((prev) => ({ ...prev, pendingHelp: pending }))
      } catch {
        // Ignore malformed SSE payload
      }
    }

    eventSource.addEventListener("sync", onSync)
    eventSource.addEventListener("audit", onAudit)
    eventSource.addEventListener("desktop", onDesktop)
    eventSource.addEventListener("snapshots", onSnapshots)
    eventSource.addEventListener("help", onHelp)

    return () => {
      eventSource.removeEventListener("sync", onSync)
      eventSource.removeEventListener("audit", onAudit)
      eventSource.removeEventListener("desktop", onDesktop)
      eventSource.removeEventListener("snapshots", onSnapshots)
      eventSource.removeEventListener("help", onHelp)
      eventSource.close()
    }
  }, [mounted, desktop?.id, resolvedOrgId, user.id])

  const formattedLastActive = !mounted
    ? "—"
    : !desktop?.lastActiveAt
      ? "never"
      : new Date(desktop.lastActiveAt).toLocaleString()

  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        kompyutah: {
          url: data.mcpUrl,
        },
      },
    },
    null,
    2
  )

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

  refreshDesktopRef.current = refreshDesktop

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

  function applyTakeover(active: boolean, byUserId: string | null) {
    setData((prev) =>
      prev.desktop
        ? {
            ...prev,
            desktop: {
              ...prev.desktop,
              takeoverActive: active,
              takeoverByUserId: byUserId,
            },
            readOnly: !(active && byUserId === user.id),
          }
        : prev
    )
  }

  async function toggleTakeover() {
    setBusyAction("takeover")
    setErrorMessage(null)
    const nextActive = !isViewerHoldingTakeover
    const before = {
      active: takeoverActive,
      byUserId: desktop?.takeoverByUserId ?? null,
    }
    if (nextActive) focusVncRef.current = true
    applyTakeover(nextActive, nextActive ? user.id : null)
    let ok = false
    try {
      if (isOwnDesktop || !resolvedOrgId) {
        const res = await api.desktop.takeover.post({ active: nextActive })
        if (res.error) {
          setErrorMessage(
            readErrorMessage(res.error, "Failed to update takeover lock")
          )
          return
        }
        const payload = res.data as DesktopResponse | null
        if (payload) setData(payload)
      } else {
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
      ok = true
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to update takeover lock"
      )
    } finally {
      if (!ok) applyTakeover(before.active, before.byUserId)
      setBusyAction(null)
    }
    if (ok) void refreshTeamDesktops()
  }

  async function settleHandoff(outcome: "done" | "declined") {
    if (handoff.phase !== "open") return
    setBusyAction("handoff")
    setErrorMessage(null)
    try {
      const body = {
        requestId: handoff.notice.id,
        outcome,
        note: outcome === "declined" ? declineNote : undefined,
      }
      const res =
        isOwnDesktop || !resolvedOrgId
          ? await api.desktop.help.resolve.post(body)
          : await api.desktop
              .team({ memberUserId: data.owner.id })
              .help.resolve.post(body, {
                query: { organizationId: resolvedOrgId },
              })
      if (res.error) {
        setErrorMessage(
          readErrorMessage(res.error, "Failed to resolve the handoff")
        )
        return
      }
      const payload = res.data as DesktopResponse | null
      if (payload) setData(payload)
      if (outcome === "declined") setDeclineNote("")
      await refreshTeamDesktops()
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to resolve the handoff"
      )
    } finally {
      setBusyAction(null)
    }
  }

  function takeControlFromHandoff() {
    focusVncRef.current = true
    if (!isViewerHoldingTakeover) {
      void toggleTakeover()
      return
    }
    const frame = vncFrameRef.current
    frame?.focus()
    try {
      frame?.contentWindow?.focus()
    } catch {
      // The iframe element is the focus target when the stream is cross-origin.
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
        mode: "filesystem",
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

  async function copyMcpJson() {
    try {
      await navigator.clipboard.writeText(mcpSnippet)
      setCopiedMcp(true)
      window.setTimeout(() => setCopiedMcp(false), 2000)
    } catch {
      setErrorMessage(
        "Could not write to clipboard. Copy the snippet manually."
      )
    }
  }

  async function handleSignOut() {
    try {
      await authClient.signOut()
    } catch {
      setErrorMessage("Could not sign out. Try again.")
      return
    }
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
    <div data-marketing data-ink={dataInk} className="min-h-svh">
      <Toaster />
      <ProductHeader
        meta={
          <span
            className={`hidden min-w-0 items-center gap-1.5 font-mono text-[11px] sm:inline-flex ${
              takeoverActive
                ? "text-[var(--accent-cobalt)]"
                : "text-[var(--fg-muted)]"
            }`}
          >
            <span
              className={`size-1.5 shrink-0 rounded-full ${statusDotClass(status, takeoverActive)}`}
              aria-hidden
            />
            <span className="truncate">{takeoverLabel}</span>
          </span>
        }
      >
        <OrganizationSwitcher
          compact
          hideSettings
          menuSettings="mobile"
          onSignOut={handleSignOut}
        />
        {billingHref ? (
          <Link
            href={billingHref}
            className={`${productNavLink} hidden font-mono text-[11px] lg:inline`}
          >
            {data.entitlement.planId} · {callsUsageText}
          </Link>
        ) : (
          <span
            className={`${productNavLink} hidden font-mono text-[11px] lg:inline`}
          >
            {data.entitlement.planId} · {callsUsageText}
          </span>
        )}
        <Link
          href="/settings/account"
          className={`${productNavLink} hidden md:inline`}
        >
          settings
        </Link>
        <InkToggle />
      </ProductHeader>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {!data.runtimeConfigured && !runtimeNoteDismissed ? (
          <div className="os-window mb-5 flex items-start gap-3 px-4 py-3 text-xs text-[var(--fg-ink)]">
            <p className="min-w-0 flex-1">
              <span className="font-semibold">
                Desktop runtime is not configured.
              </span>{" "}
              Connect a VM runtime in your environment to launch cloud desktops.
              Your MCP endpoint, live audit stream, and team controls are ready
              below.
            </p>
            <button
              type="button"
              aria-label="Dismiss runtime notice"
              className={productIconButton}
              onClick={() => {
                setRuntimeNoteDismissed(true)
                try {
                  sessionStorage.setItem("kompyutah.runtime-note", "1")
                } catch {
                  // Dismissal still holds until this view unmounts.
                }
              }}
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        ) : null}

        {/* Team Desktops Strip */}
        {teamDesktops ? (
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
                    disabled={busyAction !== null}
                    onClick={toggleSharing}
                    aria-label={
                      (desktop?.sharedWithOrg ?? true)
                        ? "shared with team"
                        : "private"
                    }
                    className={paperPill}
                  >
                    {(desktop?.sharedWithOrg ?? true) ? (
                      <>
                        <Eye className="size-3 text-[#28c840]" aria-hidden />
                        <span className="hidden sm:inline">
                          shared with team
                        </span>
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
                const selected = memberItem.userId === data.owner.id
                const isSelf = memberItem.userId === user.id
                return (
                  <button
                    key={memberItem.userId}
                    type="button"
                    disabled={!memberItem.canView || busyAction !== null}
                    onClick={() => loadMemberDesktop(memberItem.userId)}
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
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="os-window mb-5 border-[var(--accent-crimson)]/40 px-4 py-3 text-xs text-[var(--accent-crimson)]"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section>
            <div
              className={`os-window overflow-hidden ${
                handoffOpen
                  ? "border-[var(--accent-pen)]"
                  : takeoverActive
                    ? "border-[var(--accent-cobalt)]"
                    : ""
              }`}
            >
              <div className="os-titlebar flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="flex shrink-0 items-center gap-1.5"
                    aria-hidden
                  >
                    <span className="size-2.5 rounded-full bg-[#ff5f57]" />
                    <span className="size-2.5 rounded-full bg-[#febc2e]" />
                    <span className="size-2.5 rounded-full bg-[#28c840]" />
                  </div>
                  <div className="hidden min-w-0 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--fg-muted)] sm:inline-flex">
                    <span
                      className={`size-1.5 shrink-0 rounded-full ${statusDotClass(status, takeoverActive)}`}
                    />
                    <span className="truncate">
                      vnc://
                      {data.owner.name.toLowerCase().replace(/\s+/g, "-")} ·
                      display :99
                      {data.readOnly ? " · watching" : " · controlling"}
                    </span>
                  </div>
                  <span className="truncate font-mono text-[11px] text-[var(--fg-muted)] sm:hidden">
                    display :99
                  </span>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-2">
                  <span className="hidden items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--fg-ink)] md:inline-flex">
                    <span
                      className={`size-1.5 rounded-full ${statusDotClass(status, takeoverActive)}`}
                    />
                    {takeoverLabel}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] px-3.5 py-2">
                {!isOwnDesktop ? (
                  <button
                    type="button"
                    onClick={() => loadMemberDesktop(user.id)}
                    className={paperPill}
                  >
                    my desktop
                  </button>
                ) : null}
                {(data.viewerRole === "owner" || data.viewerRole === "admin") &&
                !isOwnDesktop &&
                !data.canTakeover ? (
                  <Link
                    href="/organization/billing"
                    className={`font-mono text-[11px] text-[var(--accent-cobalt)] underline-offset-4 hover:underline ${focusRing}`}
                  >
                    upgrade for handoff
                  </Link>
                ) : null}
                {isOwnDesktop && isRunning ? (
                  <button
                    type="button"
                    disabled={busyAction !== null || !canPause}
                    onClick={pauseDesktop}
                    className={paperPill}
                  >
                    <Pause className="size-3" aria-hidden />
                    <span>
                      {busyAction === "pause" ? "pausing..." : "pause"}
                    </span>
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={refreshDesktop}
                  title="Refresh desktop status"
                  aria-label="Refresh desktop status"
                  className={paperPill}
                >
                  <RefreshCw
                    className={`size-3 ${busyAction === "refresh" ? "motion-safe:animate-spin" : ""}`}
                    aria-hidden
                  />
                </button>
                {isRunning && desktop?.vncUrl ? (
                  <a
                    href={desktop.vncUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={paperPill}
                  >
                    <span>pop out</span>
                    <ExternalLink className="size-3" aria-hidden />
                  </a>
                ) : null}
                {isOwnDesktop ? (
                  <button
                    type="button"
                    disabled={busyAction !== null || !canTerminate}
                    onClick={() => {
                      setTerminateConfirmText("")
                      setTerminateDialogOpen(true)
                    }}
                    className={`${paperPill} justify-center text-[var(--accent-crimson)] max-sm:basis-full sm:ml-auto`}
                  >
                    <Trash2 className="size-3" aria-hidden />
                    <span>
                      {busyAction === "terminate"
                        ? "terminating..."
                        : "terminate"}
                    </span>
                  </button>
                ) : null}
              </div>

              {handoff.phase === "open" ? (
                <HandoffBanner
                  handoff={handoff}
                  controlling={isViewerHoldingTakeover}
                  busy={busyAction !== null}
                  canTakeControl={isOwnDesktop || data.canTakeover}
                  canSettle={canSettleHandoff({
                    isOwnDesktop,
                    canTakeover: data.canTakeover,
                  })}
                  declineNote={declineNote}
                  onDeclineNote={setDeclineNote}
                  onTakeControl={takeControlFromHandoff}
                  onDone={() => void settleHandoff("done")}
                  onDecline={() => void settleHandoff("declined")}
                  alerts={alertPermission}
                  onEnableAlerts={() => {
                    if (typeof Notification === "undefined") return
                    void Notification.requestPermission().then((result) => {
                      setAlertPermission(result)
                    })
                  }}
                />
              ) : null}

              {isRunning && desktop?.vncUrl ? (
                <>
                  <div className="relative bg-black">
                    <iframe
                      ref={vncFrameRef}
                      src={vncFrameSrc ?? desktop.vncUrl}
                      onLoad={onVncFrameLoad}
                      title="Kompyutah Cloud Desktop"
                      allow="clipboard-read; clipboard-write"
                      className={`block h-[min(46svh,720px)] min-h-[220px] w-full border-0 bg-black sm:h-[min(68vh,720px)] sm:min-h-[480px] ${
                        data.readOnly ? "pointer-events-none select-none" : ""
                      }`}
                    />
                    {data.readOnly ? (
                      <div
                        className="absolute inset-0 z-10 cursor-default"
                        aria-hidden
                      />
                    ) : null}
                  </div>
                  <DesktopControlBar
                    isControlling={isViewerHoldingTakeover}
                    canTakeControl={isOwnDesktop || data.canTakeover}
                    busy={busyAction !== null}
                    takeoverActive={takeoverActive}
                    takeoverByName={desktop.takeoverByName}
                    onToggleControl={toggleTakeover}
                  />
                </>
              ) : (
                <div className="halftone-bg flex h-[min(46svh,720px)] min-h-[220px] flex-col items-center justify-center bg-[var(--bg-paper)]/65 px-6 text-center sm:h-[min(68vh,720px)] sm:min-h-[480px]">
                  <h1 className="max-w-md text-balance text-xl font-semibold tracking-tight text-[var(--fg-ink)]">
                    {status === "paused"
                      ? `${isOwnDesktop ? "your" : `${data.owner.name}'s`} desktop is paused`
                      : status === "error"
                        ? "this desktop's vm is not running"
                        : isRunning
                          ? "desktop running, stream unavailable"
                          : isOwnDesktop
                            ? "your persistent desktop is ready"
                            : `${data.owner.name}'s desktop is stopped`}
                  </h1>
                  <p className="mt-2 max-w-md text-pretty text-sm leading-relaxed text-[var(--fg-muted)]">
                    {status === "paused"
                      ? "the vm is stopped, so it is not holding memory. files stay on disk. resume boots the desktop again."
                      : status === "error"
                        ? "the vm crashed or disappeared. open the desktop to start it again. snapshots are kept."
                        : isRunning
                          ? "the desktop is running, but its display stream URL is unavailable right now."
                          : isOwnDesktop
                            ? "boot a dedicated cloud desktop for your ai agent. connect it via mcp and inspect every action live here."
                            : "wait for this teammate to start their desktop to watch their VNC stream."}
                  </p>

                  {isOwnDesktop && !isRunning ? (
                    <button
                      type="button"
                      disabled={desktopStartDisabled({
                        busy: busyAction !== null,
                        status,
                      })}
                      onClick={startDesktop}
                      className={`btn-aqua mt-6 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
                    >
                      <Play className="size-3.5" aria-hidden />
                      <span>
                        {busyAction === "start" || status === "starting"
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

          <aside className="lg:sticky lg:top-12">
            <div className="os-window p-3.5">
              <section>
                <div className="mb-1 flex items-baseline justify-between gap-3">
                  <h2 className="font-mono text-[11px] text-[var(--fg-muted)]">
                    audit tape
                  </h2>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--fg-muted)] tabular-nums">
                    <span
                      className={`size-1.5 rounded-full ${streamDotClass(streamState)}`}
                      aria-hidden
                    />
                    {streamState} · {data.auditLogs.length}
                  </span>
                </div>
                {data.auditLogs.length === 0 ? (
                  <p className="text-pretty text-[13px] leading-relaxed text-[var(--fg-muted)]">
                    No recorded tool calls yet. Start the desktop or connect an
                    MCP client.
                  </p>
                ) : (
                  <>
                    <ul>
                      {data.auditLogs.slice(0, AUDIT_PREVIEW).map((entry) => (
                        <AuditRowItem
                          key={entry.id}
                          entry={entry}
                          mounted={mounted}
                        />
                      ))}
                    </ul>
                    {data.auditLogs.length > AUDIT_PREVIEW ? (
                      <RailFold
                        label="earlier"
                        meta={String(data.auditLogs.length - AUDIT_PREVIEW)}
                      >
                        <ul>
                          {data.auditLogs.slice(AUDIT_PREVIEW).map((entry) => (
                            <AuditRowItem
                              key={entry.id}
                              entry={entry}
                              mounted={mounted}
                            />
                          ))}
                        </ul>
                      </RailFold>
                    ) : null}
                  </>
                )}
              </section>

              <section className="mt-3 border-t border-[var(--border-subtle)] pt-3">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <h2 className="font-mono text-[11px] text-[var(--fg-muted)]">
                    checkpoints
                  </h2>
                  <span className="font-mono text-[11px] text-[var(--fg-muted)] tabular-nums">
                    {data.snapshots.length}/
                    {data.entitlement.limits.maxSnapshots}
                  </span>
                </div>
                {isOwnDesktop ? (
                  <form
                    onSubmit={createCheckpoint}
                    className="mb-2 flex items-center gap-2"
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
                      className={`min-h-8 min-w-0 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-[11px] text-[var(--fg-ink)] outline-none focus-visible:border-[var(--accent-cobalt)] disabled:opacity-50 ${focusRing}`}
                    />
                    <button
                      type="submit"
                      disabled={
                        !isRunning ||
                        atSnapshotLimit ||
                        !snapshotName.trim() ||
                        busyAction !== null
                      }
                      className={`btn-aqua px-2.5 py-1 font-mono text-[11px] font-medium disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`}
                    >
                      {busyAction === "snapshot-create" ? "saving..." : "save"}
                    </button>
                  </form>
                ) : null}
                {isOwnDesktop && atSnapshotLimit ? (
                  <p className="mb-2 text-pretty font-mono text-[11px] text-[var(--accent-crimson)]">
                    Limit reached on {data.entitlement.planName}.
                    {billingHref ? (
                      <>
                        {" "}
                        <Link
                          href={billingHref}
                          className={`underline ${focusRing}`}
                        >
                          Upgrade for more checkpoints
                        </Link>
                      </>
                    ) : null}
                  </p>
                ) : null}
                {data.snapshots.length === 0 ? (
                  <p className="text-pretty text-[13px] leading-relaxed text-[var(--fg-muted)]">
                    {isRunning
                      ? "Save a checkpoint before a risky run. Restore brings the VM disk and memory back."
                      : "Start the desktop to capture a checkpoint."}
                  </p>
                ) : (
                  <ul>
                    {data.snapshots.slice(0, SNAPSHOT_PREVIEW).map((snap) => (
                      <SnapshotRow
                        key={snap.id}
                        snap={snap}
                        mounted={mounted}
                        own={isOwnDesktop}
                        busy={busyAction !== null}
                        restoring={busyAction === `snapshot-restore:${snap.id}`}
                        onRestore={() => restoreCheckpoint(snap.id)}
                        onDelete={() => deleteCheckpoint(snap.id)}
                      />
                    ))}
                  </ul>
                )}
                {data.snapshots.length > SNAPSHOT_PREVIEW ? (
                  <RailFold
                    label="older"
                    meta={String(data.snapshots.length - SNAPSHOT_PREVIEW)}
                  >
                    <ul>
                      {data.snapshots.slice(SNAPSHOT_PREVIEW).map((snap) => (
                        <SnapshotRow
                          key={snap.id}
                          snap={snap}
                          mounted={mounted}
                          own={isOwnDesktop}
                          busy={busyAction !== null}
                          restoring={
                            busyAction === `snapshot-restore:${snap.id}`
                          }
                          onRestore={() => restoreCheckpoint(snap.id)}
                          onDelete={() => deleteCheckpoint(snap.id)}
                        />
                      ))}
                    </ul>
                  </RailFold>
                ) : null}
              </section>

              <RailFold
                label="machine"
                meta={`${data.entitlement.planName.toLowerCase()} · ${
                  takeoverActive ? "human" : "agent"
                }`}
                aside={
                  billingHref ? (
                    <Link
                      href={billingHref}
                      className={`font-mono text-[11px] text-[var(--accent-cobalt)] hover:underline ${focusRing}`}
                    >
                      {data.entitlement.planId === "free"
                        ? "upgrade"
                        : "billing"}
                    </Link>
                  ) : null
                }
              >
                <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 font-mono text-[11px]">
                  <dt className="text-[var(--fg-muted)]">plan</dt>
                  <dd className="text-right text-[var(--fg-ink)]">
                    {data.entitlement.planName.toLowerCase()}
                    {data.entitlement.subscriptionStatus === "trialing"
                      ? " (trial)"
                      : ""}
                  </dd>
                  <dt className="text-[var(--fg-muted)]">mcp today</dt>
                  <dd className="text-right text-[var(--fg-ink)] tabular-nums">
                    {data.entitlement.limits.dailyMcpCallsLimit !== null
                      ? `${data.entitlement.usage.mcpCallsToday} / ${data.entitlement.limits.dailyMcpCallsLimit}`
                      : `${data.entitlement.usage.mcpCallsToday} · unlimited`}
                  </dd>
                  <dt className="text-[var(--fg-muted)]">control</dt>
                  <dd
                    className={`text-right ${
                      takeoverActive
                        ? "text-[var(--accent-cobalt)]"
                        : "text-[var(--fg-ink)]"
                    }`}
                  >
                    {takeoverActive
                      ? `human · ${desktop?.takeoverByName ?? "owner"}`
                      : "agent enabled"}
                  </dd>
                  <dt className="text-[var(--fg-muted)]">sandbox</dt>
                  <dd className="truncate text-right text-[var(--fg-ink)]">
                    {desktop?.sandboxId ?? "not provisioned"}
                  </dd>
                  <dt className="text-[var(--fg-muted)]">last active</dt>
                  <dd className="text-right text-[var(--fg-ink)]">
                    {formattedLastActive}
                  </dd>
                </dl>
              </RailFold>

              {isOwnDesktop ? (
                <RailFold label="mcp.json" meta="browser sign-in">
                  <p className="mb-2 text-[13px] leading-relaxed text-[var(--fg-muted)]">
                    Signs in through the browser. No API key.
                  </p>
                  <div className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-chrome)]">
                    <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-3 py-2">
                      <span className="truncate font-mono text-[11px] text-[var(--fg-muted)]">
                        mcp.json
                      </span>
                      <button
                        type="button"
                        onClick={copyMcpJson}
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--fg-ink)] ${focusRing}`}
                      >
                        {copiedMcp ? (
                          <Check
                            className="size-3 text-[#28c840]"
                            aria-hidden
                          />
                        ) : (
                          <Copy className="size-3" aria-hidden />
                        )}
                        <span>{copiedMcp ? "copied" : "copy"}</span>
                      </button>
                    </div>
                    <pre className="overflow-x-auto bg-[var(--bg-paper)] p-3 font-mono text-[12px] leading-relaxed text-[var(--fg-ink)]">
                      <code>{mcpSnippet}</code>
                    </pre>
                  </div>
                </RailFold>
              ) : null}
            </div>
          </aside>
        </div>
      </main>

      {terminateDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setTerminateDialogOpen(false)
              setTerminateConfirmText("")
            }
          }}
        >
          <div
            className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm"
            aria-hidden
          />
          <div className="relative z-50 w-full max-w-md os-window">
            <div className="os-titlebar flex items-center justify-between gap-3 px-3.5 py-2.5">
              <h3 className="font-mono text-[11px] font-medium text-[var(--fg-ink)]">
                Terminate cloud desktop VM?
              </h3>
              <button
                type="button"
                onClick={() => {
                  setTerminateDialogOpen(false)
                  setTerminateConfirmText("")
                }}
                className={`flex size-6 shrink-0 items-center justify-center rounded-md text-[var(--fg-muted)] hover:text-[var(--fg-ink)] ${focusRing}`}
                aria-label="Close"
              >
                <span className="size-3.5">✕</span>
              </button>
            </div>
            <div className="px-3.5 py-3">
              <p className="font-mono text-[11px] text-[var(--fg-ink)] leading-relaxed">
                This permanently destroys sandbox{" "}
                <span className="font-medium">
                  {desktop?.sandboxId ?? "active"}
                </span>{" "}
                and wipes all unsaved files, running apps, and browser state on
                this VM. Saved checkpoints remain intact; clicking{" "}
                <strong>start desktop</strong> afterward boots a fresh VM from
                the latest template.
              </p>
              <div className="mt-4 space-y-1.5">
                <label
                  htmlFor="terminate-confirm-input"
                  className="block font-mono text-[11px] text-[var(--fg-muted)]"
                >
                  Type{" "}
                  <strong className="text-[var(--fg-ink)]">TERMINATE</strong> to
                  confirm
                </label>
                <input
                  id="terminate-confirm-input"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={terminateConfirmText}
                  onChange={(event) =>
                    setTerminateConfirmText(event.target.value)
                  }
                  placeholder="Type TERMINATE to confirm"
                  disabled={busyAction === "terminate"}
                  className="w-full rounded-md border border-[var(--accent-crimson)]/40 bg-[var(--bg-paper)] px-2.5 py-1.5 font-mono text-xs text-[var(--fg-ink)] outline-none focus:border-[var(--accent-crimson)] disabled:opacity-50"
                />
              </div>
            </div>
            <div className="border-t border-[var(--border-subtle)] px-3.5 py-2.5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setTerminateDialogOpen(false)
                  setTerminateConfirmText("")
                }}
                disabled={busyAction === "terminate"}
                className={paperPill}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={terminateDesktop}
                disabled={
                  terminateConfirmText.trim() !== "TERMINATE" ||
                  busyAction !== null
                }
                className={`${paperPill} text-[var(--accent-crimson)] border-[var(--accent-crimson)]/50 hover:bg-[var(--accent-crimson)]/10`}
              >
                {busyAction === "terminate"
                  ? "Terminating..."
                  : "Terminate desktop"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function RailFold({
  label,
  meta,
  aside,
  children,
}: {
  label: string
  meta?: string
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="mt-2 flex items-start gap-3 border-t border-[var(--border-subtle)] pt-1">
      <details className="group min-w-0 flex-1">
        <summary
          className={`flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-sm py-1.5 marker:content-none [&::-webkit-details-marker]:hidden ${focusRing}`}
        >
          <ChevronRight
            className="size-3 shrink-0 translate-y-px text-[var(--fg-muted)] transition-transform group-open:rotate-90"
            aria-hidden
          />
          <span className="shrink-0 font-mono text-[11px] text-[var(--fg-muted)]">
            {label}
          </span>
          {meta ? (
            <span className="min-w-0 flex-1 truncate text-right font-mono text-[11px] text-[var(--fg-ink)]">
              {meta}
            </span>
          ) : null}
        </summary>
        <div className="pb-1">{children}</div>
      </details>
      {aside ? <div className="shrink-0 py-1.5">{aside}</div> : null}
    </div>
  )
}

function SnapshotRow({
  snap,
  mounted,
  own,
  busy,
  restoring,
  onRestore,
  onDelete,
}: {
  snap: SnapshotDto
  mounted: boolean
  own: boolean
  busy: boolean
  restoring: boolean
  onRestore: () => void
  onDelete: () => void
}) {
  return (
    <li className="border-t border-[var(--border-subtle)] py-1.5 font-mono text-[11px] first:border-t-0">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium text-[var(--fg-ink)]">
          {snap.name}
        </span>
        <span className="text-[10px] text-[var(--fg-muted)]">{snap.mode}</span>
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-[var(--fg-muted)]">
        <span>{mounted ? new Date(snap.createdAt).toLocaleString() : "—"}</span>
        {own ? (
          <div className="flex items-center">
            <button
              type="button"
              disabled={busy}
              onClick={onRestore}
              className={`inline-flex min-h-8 cursor-pointer items-center gap-1 text-[var(--accent-cobalt)] hover:underline disabled:opacity-45 ${focusRing}`}
            >
              <RotateCcw className="size-2.5" aria-hidden />
              <span>{restoring ? "restoring..." : "restore"}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onDelete}
              aria-label={`Delete snapshot ${snap.name}`}
              className={`inline-flex size-8 cursor-pointer items-center justify-center text-[var(--accent-crimson)] hover:opacity-75 disabled:opacity-45 ${focusRing}`}
            >
              <Trash2 className="size-3" aria-hidden />
            </button>
          </div>
        ) : null}
      </div>
    </li>
  )
}

function AuditRowItem({
  entry,
  mounted,
}: {
  entry: AuditLogDto
  mounted: boolean
}) {
  const card = presentHandoffAudit(entry)
  const timeLabel = mounted
    ? new Date(entry.createdAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      })
    : "--:--:--"
  const action = entry.tool.startsWith(`${entry.actor}.`)
    ? entry.tool
    : `${entry.actor}.${entry.tool}`

  if (card.card) {
    return (
      <li className="py-1.5">
        <div className="rounded-md border border-[var(--accent-pen)]/50 bg-[var(--bg-surface)] px-2.5 py-2">
          <div className="flex items-baseline justify-between gap-2 font-mono text-[11px]">
            <span className="font-medium text-[var(--fg-ink)]">
              {card.title}
            </span>
            <time className="shrink-0 text-[10px] text-[var(--fg-muted)] tabular-nums">
              {timeLabel}
            </time>
          </div>
          <p className="mt-1 font-mono text-[11px] text-[var(--fg-muted)]">
            {card.detail}
          </p>
          {card.durationLabel ? (
            <p className="mt-1 font-mono text-[10px] text-[var(--fg-ink)]">
              held {card.durationLabel}
            </p>
          ) : null}
        </div>
      </li>
    )
  }

  return (
    <li className="grid grid-cols-[4.25rem_minmax(0,1fr)] gap-3">
      <time className="py-1.5 text-right font-mono text-[10px] text-[var(--fg-muted)] tabular-nums">
        {timeLabel}
      </time>
      <div className="min-w-0 border-l border-[var(--border-subtle)] py-1.5 pl-3">
        <div className="flex items-baseline justify-between gap-2 font-mono text-[11px]">
          <span className="truncate font-medium text-[var(--fg-ink)]">
            {action}
          </span>
          <span
            className={`shrink-0 text-[10px] ${auditStatusClass(entry.status)}`}
          >
            {entry.status}
          </span>
        </div>
        <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--fg-muted)]">
          {entry.summary}
        </p>
      </div>
    </li>
  )
}
