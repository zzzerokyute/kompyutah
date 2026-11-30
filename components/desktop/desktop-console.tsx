"use client"

import {
  Check,
  Copy,
  ExternalLink,
  History,
  LogOut,
  Monitor,
  MousePointerClick,
  Pause,
  Play,
  RefreshCw,
  Settings,
  ShieldAlert,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { authClient } from "@/lib/auth-client"
import { api } from "@/lib/eden"
import type {
  AuditLogDto,
  DesktopResponse,
  DesktopStatus,
} from "@/server/routes/desktop/model"

type DesktopConsoleProps = {
  initialData: DesktopResponse
  initialError?: string | null
  user: {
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

export function DesktopConsole({
  initialData,
  initialError = null,
  user,
}: DesktopConsoleProps) {
  const router = useRouter()
  const [data, setData] = useState<DesktopResponse>(initialData)
  const [busyAction, setBusyAction] = useState<
    "start" | "pause" | "refresh" | "takeover" | null
  >(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError)
  const [copiedMcp, setCopiedMcp] = useState(false)
  const [mounted, setMounted] = useState(false)

  const desktop = data.desktop
  const status: DesktopStatus = desktop?.status ?? "stopped"
  const takeoverActive = desktop?.takeoverActive ?? false
  const isRunning = status === "running"
  const canPause = isRunning && Boolean(desktop?.sandboxId)

  useEffect(() => {
    setMounted(true)
  }, [])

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

  async function refreshDesktop() {
    setBusyAction("refresh")
    setErrorMessage(null)
    try {
      const res = await api.desktop.get()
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
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to pause desktop"
      )
    } finally {
      setBusyAction(null)
    }
  }

  async function toggleTakeover() {
    setBusyAction("takeover")
    setErrorMessage(null)
    try {
      const res = await api.desktop.takeover.post({ active: !takeoverActive })
      if (res.error) {
        setErrorMessage(
          readErrorMessage(res.error, "Failed to update takeover lock")
        )
        return
      }
      const payload = res.data as DesktopResponse | null
      if (payload) {
        setData(payload)
      }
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
    await authClient.signOut()
    router.push("/")
    router.refresh()
  }

  return (
    <div className="min-h-svh bg-[#FAF9F5] text-[#161B22] dark:bg-[#12151B] dark:text-[#F2F1EC]">
      {/* Slim Top Bar */}
      <header className="sticky top-0 z-30 h-11 border-b border-black/10 bg-[#FAF9F5]/90 backdrop-blur-md dark:border-white/10 dark:bg-[#12151B]/90">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 text-xs sm:px-6">
          <div className="flex items-center gap-3">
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
              <span>{takeoverActive ? "human control" : status}</span>
            </span>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <span className="hidden font-mono text-[11px] text-[#5C6776] dark:text-[#98A2B3] sm:inline">
              {user.email}
            </span>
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
              <span>sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {!data.runtimeConfigured ? (
          <div className="mb-5 rounded-xl border border-amber-500/35 bg-amber-50/80 px-4 py-3 text-xs text-amber-950 dark:border-amber-400/30 dark:bg-amber-950/30 dark:text-amber-200">
            <span className="font-semibold">E2B runtime not configured.</span>{" "}
            Set <code className="font-mono">E2B_API_URL</code> and{" "}
            <code className="font-mono">E2B_API_KEY</code> in{" "}
            <code className="font-mono">.env</code> (see{" "}
            <code className="font-mono">infra/e2b/README.md</code>) to launch
            real Firecracker desktops. Your Better Auth OAuth MCP endpoint and
            takeover controls are ready below.
          </div>
        ) : null}

        {takeoverActive ? (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-[#2B6CE6]/40 bg-[#2B6CE6]/10 px-4 py-3 text-xs text-[#1D4ED8] dark:text-[#93C5FD]">
            <ShieldAlert className="size-4 shrink-0" aria-hidden />
            <span>
              <strong>Human takeover active</strong> — incoming MCP mutations
              are paused until you release control.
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
          {/* Primary VNC Desktop Frame */}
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
                    vnc://kompyutah · display :99
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    aria-pressed={takeoverActive}
                    onClick={toggleTakeover}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-medium transition-colors disabled:opacity-45 ${
                      takeoverActive
                        ? "border-[#2B6CE6] bg-[#2B6CE6] text-white"
                        : "border-black/15 bg-white text-[#161B22] hover:bg-black/5 dark:border-white/15 dark:bg-[#1A1F28] dark:text-[#F2F1EC] dark:hover:bg-white/5"
                    }`}
                  >
                    <MousePointerClick className="size-3" aria-hidden />
                    <span>
                      {busyAction === "takeover"
                        ? "updating..."
                        : takeoverActive
                          ? "release control"
                          : "take over"}
                    </span>
                  </button>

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
                      ? "your desktop is paused"
                      : status === "error"
                        ? "desktop encountered an error"
                        : isRunning
                          ? "desktop running (vnc url unavailable)"
                          : "your persistent desktop is ready"}
                  </h1>

                  <p className="mt-1.5 max-w-md text-sm text-[#5C6776] dark:text-[#98A2B3]">
                    {status === "paused"
                      ? "files, browser cookies, and working memory are preserved on disk. resume whenever you want to watch or step in."
                      : isRunning
                        ? "the sandbox is running, but no VNC URL was returned. set E2B_SANDBOX_URL for local Lima/Embed streams."
                        : "boot a dedicated cloud desktop for your ai agent. connect it via mcp and inspect every action live here."}
                  </p>

                  {!isRunning ? (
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

          {/* Right Sidebar: MCP Config, Machine Info & Audit Trail */}
          <aside className="space-y-5 lg:col-span-4">
            <div className="overflow-hidden rounded-xl border border-black/12 bg-white shadow-sm dark:border-white/12 dark:bg-[#1A1F28]">
              <div className="flex items-center justify-between border-b border-black/10 bg-[#F3F2EC] px-3.5 py-2 dark:border-white/10 dark:bg-[#212733]">
                <span className="font-mono text-[11px] font-medium">
                  mcp.json
                </span>
                <button
                  type="button"
                  onClick={copyMcpJson}
                  className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] text-[#5C6776] transition-colors hover:bg-black/5 hover:text-[#161B22] dark:text-[#98A2B3] dark:hover:bg-white/5 dark:hover:text-[#F2F1EC]"
                >
                  {copiedMcp ? (
                    <Check className="size-3 text-emerald-500" aria-hidden />
                  ) : (
                    <Copy className="size-3" aria-hidden />
                  )}
                  <span>{copiedMcp ? "copied" : "copy"}</span>
                </button>
              </div>

              <div className="p-3.5">
                <p className="mb-2.5 font-mono text-[11px] text-[#5C6776] dark:text-[#98A2B3]">
                  Authenticates via Better Auth OAuth 2.1 / CIMD in your browser
                  — no static API key required.
                </p>
                <pre className="overflow-x-auto rounded-lg border border-black/10 bg-[#FAF9F5] p-3 font-mono text-[11px] leading-relaxed dark:border-white/10 dark:bg-[#12151B]">
                  <code>{mcpSnippet}</code>
                </pre>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-black/12 bg-white shadow-sm dark:border-white/12 dark:bg-[#1A1F28]">
              <div className="border-b border-black/10 bg-[#F3F2EC] px-3.5 py-2 font-mono text-[11px] font-medium dark:border-white/10 dark:bg-[#212733]">
                machine details
              </div>
              <dl className="divide-y divide-black/8 px-3.5 font-mono text-xs dark:divide-white/8">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#5C6776] dark:text-[#98A2B3]">status</dt>
                  <dd className="font-medium">{status}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#5C6776] dark:text-[#98A2B3]">
                    control
                  </dt>
                  <dd className="font-medium">
                    {takeoverActive ? "human lock" : "agent enabled"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#5C6776] dark:text-[#98A2B3]">
                    sandbox id
                  </dt>
                  <dd className="max-w-[180px] truncate">
                    {desktop?.sandboxId ?? "not provisioned"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#5C6776] dark:text-[#98A2B3]">
                    template
                  </dt>
                  <dd>{desktop?.templateId ?? "base"}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[#5C6776] dark:text-[#98A2B3]">
                    last active
                  </dt>
                  <dd className="text-right">{formattedLastActive}</dd>
                </div>
              </dl>
            </div>

            <div className="overflow-hidden rounded-xl border border-black/12 bg-white shadow-sm dark:border-white/12 dark:bg-[#1A1F28]">
              <div className="flex items-center justify-between border-b border-black/10 bg-[#F3F2EC] px-3.5 py-2 font-mono text-[11px] font-medium dark:border-white/10 dark:bg-[#212733]">
                <span className="inline-flex items-center gap-1.5">
                  <History className="size-3" aria-hidden />
                  <span>session audit trail</span>
                </span>
                <span className="text-[#5C6776] dark:text-[#98A2B3]">
                  {data.auditLogs.length}
                </span>
              </div>

              {data.auditLogs.length === 0 ? (
                <p className="p-3.5 font-mono text-[11px] text-[#5C6776] dark:text-[#98A2B3]">
                  No recorded tool calls yet. Start your desktop or connect an
                  MCP client.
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
