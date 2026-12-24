"use client"

import type { OrganizationAuthClient } from "@better-auth-ui/core/plugins/organization"
import { useAuth } from "@better-auth-ui/react"
import { useActiveOrganization } from "@better-auth-ui/react/plugins/organization"
import {
  AlertTriangle,
  ArrowUpCircle,
  ExternalLink,
  Eye,
  MousePointerClick,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"

import { OrganizationSwitcher } from "@/components/auth/organization/organization-switcher"
import {
  DesktopInspector,
  type StreamState,
} from "@/components/desktop/desktop-sidebar-sections"
import { HandoffBanner } from "@/components/desktop/handoff-banner"
import { TeamDesktopsStrip } from "@/components/desktop/team-desktops-strip"
import { VncFrame } from "@/components/desktop/vnc-frame"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)]"
const vncBoxClassName =
  "h-[calc(100svh-8.5rem)] min-h-[420px] w-full sm:min-h-[540px]"
const paperPill = `btn-paper inline-flex min-h-8 items-center gap-1.5 px-2.5 py-1 font-mono text-[11px] font-medium disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`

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
    | "upgrade"
    | `snapshot-restore:${string}`
    | `snapshot-delete:${string}`
    | null
  >(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError)
  const [terminateDialogOpen, setTerminateDialogOpen] = useState(false)
  const [terminateConfirmText, setTerminateConfirmText] = useState("")
  const [upgradeDialogOpen, setUpgradeDialogOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [runtimeNoteDismissed, setRuntimeNoteDismissed] = useState(false)
  const [streamState, setStreamState] = useState<StreamState>("connecting")
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [declineNote, setDeclineNote] = useState("")
  const [alertPermission, setAlertPermission] = useState<
    NotificationPermission | "unsupported"
  >("unsupported")
  const vncFrameRef = useRef<HTMLIFrameElement>(null)
  const vncObserverRef = useRef<MutationObserver | null>(null)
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

  useEffect(() => {
    return () => {
      vncObserverRef.current?.disconnect()
      vncObserverRef.current = null
    }
  }, [])

  const onVncFrameLoad = useCallback(
    (event: React.SyntheticEvent<HTMLIFrameElement>) => {
      vncObserverRef.current?.disconnect()
      vncObserverRef.current = null

      const frame = event.currentTarget
      const root = frame.contentDocument?.documentElement
      if (!root) return
      const apply = () => setVncFrameViewOnly(frame, vncViewOnlyRef.current)
      apply()
      if (root.classList.contains("noVNC_connected")) return
      // noVNC reads view_only from the URL when it connects, so a toggle made
      // before then is applied again once the page reports a connection.
      const observer = new MutationObserver(() => {
        if (root.classList.contains("noVNC_connected")) {
          apply()
          observer.disconnect()
          if (vncObserverRef.current === observer) {
            vncObserverRef.current = null
          }
        }
      })
      observer.observe(root, { attributes: true, attributeFilter: ["class"] })
      vncObserverRef.current = observer
    },
    []
  )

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

  const refreshTeamDesktops = useCallback(
    async (orgId = resolvedOrgId) => {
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
    },
    [resolvedOrgId]
  )

  const loadMemberDesktop = useCallback(
    async (memberUserId: string, orgId = resolvedOrgId) => {
      setBusyAction("refresh")
      setErrorMessage(null)
      try {
        if (memberUserId === user.id || !orgId) {
          const res = await api.desktop.get()
          if (res.error) {
            setErrorMessage(
              readErrorMessage(res.error, "Failed to load desktop")
            )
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
    },
    [resolvedOrgId, user.id]
  )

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

  async function upgradeDesktop() {
    setBusyAction("upgrade")
    setErrorMessage(null)
    try {
      const res = await api.desktop.upgrade.post()
      if (res.error) {
        setErrorMessage(
          readErrorMessage(res.error, "Failed to upgrade desktop")
        )
        return
      }
      const payload = res.data as DesktopResponse | null
      if (payload) {
        setData(payload)
        setVncFrameSrc(null)
      }
      setUpgradeDialogOpen(false)
      await refreshTeamDesktops()
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to upgrade desktop"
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

  const toggleTakeover = useCallback(async () => {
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
  }, [
    data.owner.id,
    desktop?.takeoverByUserId,
    isOwnDesktop,
    isViewerHoldingTakeover,
    refreshTeamDesktops,
    resolvedOrgId,
    takeoverActive,
    user.id,
  ])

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

  const toggleSharing = useCallback(async () => {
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
  }, [desktop?.sharedWithOrg, isOwnDesktop, refreshTeamDesktops])

  const createCheckpoint = useCallback(async (clean: string) => {
    if (!clean) return false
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
        return false
      }
      const payload = res.data as DesktopResponse | null
      if (payload) {
        setData(payload)
      }
      return true
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Failed to save checkpoint snapshot"
      )
      return false
    } finally {
      setBusyAction(null)
    }
  }, [])

  const restoreCheckpoint = useCallback(async (snapshotId: string) => {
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
  }, [])

  const deleteCheckpoint = useCallback(async (snapshotId: string) => {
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
  }, [])

  const handleCopyError = useCallback((message: string) => {
    setErrorMessage(message)
  }, [])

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
          href="/settings/vault"
          className={`${productNavLink} hidden md:inline`}
        >
          vault
        </Link>
        <Link
          href="/settings/account"
          className={`${productNavLink} hidden md:inline`}
        >
          settings
        </Link>
        <InkToggle />
      </ProductHeader>

      <main className="mx-auto w-full max-w-[1640px] px-3 py-3 sm:px-4">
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
          <TeamDesktopsStrip
            teamDesktops={teamDesktops}
            ownerId={data.owner.id}
            userId={user.id}
            isOwnDesktop={isOwnDesktop}
            sharedWithOrg={desktop?.sharedWithOrg ?? true}
            busy={busyAction !== null}
            onToggleSharing={toggleSharing}
            onSelectMember={loadMemberDesktop}
          />
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="os-window mb-5 border-[var(--accent-crimson)]/40 px-4 py-3 text-xs text-[var(--accent-crimson)]"
          >
            {errorMessage}
          </div>
        ) : null}

        <div
          className={`grid grid-cols-1 items-start gap-4 ${
            inspectorOpen
              ? "lg:grid-cols-[minmax(0,1fr)_340px]"
              : "lg:grid-cols-1"
          }`}
        >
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
              <div className="os-titlebar flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className="flex shrink-0 items-center gap-1.5"
                    aria-hidden
                  >
                    <span className="size-2.5 rounded-full bg-[#ff5f57]" />
                    <span className="size-2.5 rounded-full bg-[#febc2e]" />
                    <span className="size-2.5 rounded-full bg-[#28c840]" />
                  </div>
                  <div className="hidden min-w-0 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--fg-muted)] sm:inline-flex">
                    <span
                      className={`size-1.5 shrink-0 rounded-full ${statusDotClass(status, takeoverActive)}`}
                    />
                    <span className="truncate">
                      vnc://
                      {data.owner.name.toLowerCase().replace(/\s+/g, "-")} · :99
                    </span>
                  </div>
                  <span className="truncate font-mono text-[11px] text-[var(--fg-muted)] sm:hidden">
                    :99
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--fg-ink)]">
                    <span
                      className={`size-1.5 rounded-full ${statusDotClass(status, takeoverActive)}`}
                      aria-hidden
                    />
                    {takeoverLabel}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {isRunning && desktop?.vncUrl ? (
                    isOwnDesktop || data.canTakeover ? (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        aria-pressed={isViewerHoldingTakeover}
                        onClick={toggleTakeover}
                        className={`inline-flex min-h-8 items-center gap-1.5 px-3 py-1 font-mono text-[11px] font-medium disabled:cursor-not-allowed disabled:opacity-50 ${focusRing} ${
                          isViewerHoldingTakeover ? "btn-paper" : "btn-aqua"
                        }`}
                      >
                        {isViewerHoldingTakeover ? (
                          <MousePointerClick className="size-3" aria-hidden />
                        ) : (
                          <Eye className="size-3" aria-hidden />
                        )}
                        <span>
                          {isViewerHoldingTakeover
                            ? busyAction === "takeover"
                              ? "Releasing..."
                              : "Release control"
                            : busyAction === "takeover"
                              ? "Taking control..."
                              : "Take control"}
                        </span>
                      </button>
                    ) : (
                      <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--fg-muted)]">
                        <Eye className="size-3" aria-hidden />
                        <span>Watching</span>
                        {takeoverActive && desktop.takeoverByName ? (
                          <span className="hidden max-w-[120px] truncate sm:inline">
                            · {desktop.takeoverByName}
                          </span>
                        ) : null}
                      </span>
                    )
                  ) : null}
                  {!isOwnDesktop ? (
                    <button
                      type="button"
                      onClick={() => loadMemberDesktop(user.id)}
                      className={paperPill}
                    >
                      my desktop
                    </button>
                  ) : null}
                  {(data.viewerRole === "owner" ||
                    data.viewerRole === "admin") &&
                  !isOwnDesktop &&
                  !data.canTakeover ? (
                    <Link
                      href="/organization/billing"
                      className={`font-mono text-[11px] text-[var(--accent-cobalt)] underline-offset-4 hover:underline ${focusRing}`}
                    >
                      upgrade for handoff
                    </Link>
                  ) : null}
                  {isOwnDesktop && desktop && data.imageUpdate.available ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setUpgradeDialogOpen(true)}
                      className={`${paperPill} border-[var(--accent-cobalt)]/45 text-[var(--accent-cobalt)]`}
                    >
                      <ArrowUpCircle className="size-3" aria-hidden />
                      <span>
                        {busyAction === "upgrade"
                          ? "updating..."
                          : `update to v${data.imageUpdate.latestVersion}`}
                      </span>
                    </button>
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
                  {canTerminate && status !== "stopped" ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => {
                        setTerminateConfirmText("")
                        setTerminateDialogOpen(true)
                      }}
                      className={`${paperPill} text-[var(--accent-crimson)]`}
                    >
                      <Trash2 className="size-3" aria-hidden />
                      <span>
                        {busyAction === "terminate"
                          ? "terminating..."
                          : "terminate"}
                      </span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setInspectorOpen((prev) => !prev)}
                    aria-label={
                      inspectorOpen ? "Collapse inspector" : "Expand inspector"
                    }
                    title={
                      inspectorOpen ? "Collapse inspector" : "Expand inspector"
                    }
                    className={`${paperPill} max-lg:hidden`}
                  >
                    {inspectorOpen ? (
                      <PanelRightClose className="size-3.5" aria-hidden />
                    ) : (
                      <PanelRightOpen className="size-3.5" aria-hidden />
                    )}
                  </button>
                </div>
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
                  canApprove={isOwnDesktop}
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
                <div className="relative bg-black">
                  <VncFrame
                    // A restore starts another sandbox behind the same URL.
                    key={desktop.sandboxId}
                    frameRef={vncFrameRef}
                    src={vncFrameSrc ?? desktop.vncUrl}
                    onLoad={onVncFrameLoad}
                    boxClassName={vncBoxClassName}
                    className={`${vncBoxClassName} block border-0 bg-black ${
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
              ) : (
                <div className="halftone-bg flex h-[calc(100svh-8.5rem)] min-h-[420px] flex-col items-center justify-center bg-[var(--bg-paper)]/65 px-6 text-center sm:min-h-[540px]">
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

          <DesktopInspector
            className={inspectorOpen ? "" : "lg:hidden"}
            auditLogs={data.auditLogs}
            streamState={streamState}
            mounted={mounted}
            snapshots={data.snapshots}
            maxSnapshots={data.entitlement.limits.maxSnapshots}
            planId={data.entitlement.planId}
            planName={data.entitlement.planName}
            mcpCallsToday={data.entitlement.usage.mcpCallsToday}
            dailyMcpCallsLimit={data.entitlement.limits.dailyMcpCallsLimit}
            billingHref={billingHref}
            isOwnDesktop={isOwnDesktop}
            isRunning={isRunning}
            busy={busyAction !== null}
            creatingSnapshot={busyAction === "snapshot-create"}
            restoringSnapshotId={
              busyAction?.startsWith("snapshot-restore:")
                ? busyAction.slice("snapshot-restore:".length)
                : null
            }
            mcpUrl={data.mcpUrl}
            takeoverActive={takeoverActive}
            takeoverByName={desktop?.takeoverByName ?? null}
            sandboxId={desktop?.sandboxId ?? null}
            formattedLastActive={formattedLastActive}
            imageVersion={desktop?.imageVersion ?? null}
            updateAvailable={
              isOwnDesktop && Boolean(desktop) && data.imageUpdate.available
            }
            onOpenUpgrade={
              isOwnDesktop && desktop && data.imageUpdate.available
                ? () => setUpgradeDialogOpen(true)
                : undefined
            }
            onCreateCheckpoint={createCheckpoint}
            onRestoreCheckpoint={restoreCheckpoint}
            onDeleteCheckpoint={deleteCheckpoint}
            onCopyError={handleCopyError}
          />
        </div>
      </main>

      <Dialog
        open={terminateDialogOpen}
        onOpenChange={(open) => {
          setTerminateDialogOpen(open)
          if (!open) setTerminateConfirmText("")
        }}
      >
        <DialogContent className="border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--fg-ink)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-mono text-xs font-medium text-[var(--fg-ink)]">
              <AlertTriangle
                className="size-4 shrink-0 text-[var(--accent-crimson)]"
                aria-hidden
              />
              <span>Terminate cloud desktop VM?</span>
            </DialogTitle>
            <DialogDescription className="font-mono text-[11px] leading-relaxed text-[var(--fg-muted)]">
              This permanently destroys sandbox{" "}
              <span className="font-medium text-[var(--fg-ink)]">
                {desktop?.sandboxId ?? "active"}
              </span>{" "}
              and wipes all unsaved files, running apps, and browser state on
              this VM. Saved checkpoints remain intact; clicking{" "}
              <strong className="text-[var(--fg-ink)]">start desktop</strong>{" "}
              afterward boots a fresh VM from the latest template.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <label
              htmlFor="terminate-confirm-input"
              className="block font-mono text-[11px] text-[var(--fg-muted)]"
            >
              Type <strong className="text-[var(--fg-ink)]">TERMINATE</strong>{" "}
              to confirm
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
              className="w-full rounded-md border border-[var(--accent-crimson)]/40 bg-[var(--bg-paper)] px-2.5 py-1.5 font-mono text-xs text-[var(--fg-ink)] outline-none focus:border-[var(--accent-crimson)] disabled:opacity-50"
            />
          </div>

          <DialogFooter className="border-[var(--border-subtle)] bg-[var(--bg-chrome)]">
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
              className={`${paperPill} border-[var(--accent-crimson)]/50 text-[var(--accent-crimson)] hover:bg-[var(--accent-crimson)]/10`}
            >
              <Trash2 className="size-3" aria-hidden />
              <span>
                {busyAction === "terminate"
                  ? "Terminating..."
                  : "Terminate desktop"}
              </span>
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={upgradeDialogOpen} onOpenChange={setUpgradeDialogOpen}>
        <DialogContent className="border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--fg-ink)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-mono text-xs font-medium text-[var(--fg-ink)]">
              <ArrowUpCircle
                className="size-4 shrink-0 text-[var(--accent-cobalt)]"
                aria-hidden
              />
              <span>Update desktop to v{data.imageUpdate.latestVersion}</span>
            </DialogTitle>
            <DialogDescription className="font-mono text-[11px] leading-relaxed text-[var(--fg-muted)]">
              {data.imageUpdate.summary}
            </DialogDescription>
          </DialogHeader>
          {data.imageUpdate.highlights.length > 0 ? (
            <ul className="space-y-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-3 py-2.5 font-mono text-[11px] text-[var(--fg-ink)]">
              {data.imageUpdate.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span
                    className="mt-1.5 size-1 shrink-0 rounded-full bg-[var(--accent-cobalt)]"
                    aria-hidden
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 font-mono text-[11px] leading-relaxed text-[var(--fg-muted)]">
            <span className="font-medium text-[var(--fg-ink)]">
              Your files (~/workspace, ~/notes), Chrome profile, and mise tools
              are preserved.
            </span>{" "}
            Running apps will restart, and checkpoints saved on older versions
            will be cleared.
          </p>
          <DialogFooter className="gap-2">
            <button
              type="button"
              onClick={() => setUpgradeDialogOpen(false)}
              disabled={busyAction === "upgrade"}
              className={paperPill}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={upgradeDesktop}
              disabled={busyAction !== null}
              className={`btn-aqua inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] font-medium disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
            >
              <ArrowUpCircle className="size-3" aria-hidden />
              <span>
                {busyAction === "upgrade" ? "updating..." : "Update desktop"}
              </span>
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
