"use client"

import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  RotateCcw,
  Trash2,
} from "lucide-react"
import Link from "next/link"
import { memo, useMemo, useState } from "react"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  agentConnectPrompt,
  copyPromptLabel,
  runCopyPrompt,
  type CopyPromptPhase,
} from "@/lib/agent-prompt"
import { presentHandoffAudit } from "@/lib/handoff"
import { mcpClientGuides } from "@/lib/mcp-clients"
import type { AuditLogDto, SnapshotDto } from "@/server/routes/desktop/model"

export type StreamState = "live" | "connecting" | "paused"
export type InspectorTab = "activity" | "checkpoints" | "connect"

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)]"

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

type AuditFilter = "all" | "agent" | "human" | "errors"

function actorBadgeClass(actor: string): string {
  switch (actor) {
    case "agent":
      return "border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt)]/10 text-[var(--accent-cobalt)]"
    case "human":
      return "border-[var(--accent-sky)]/35 bg-[var(--accent-sky)]/10 text-[var(--accent-sky)]"
    default:
      return "border-[var(--border-subtle)] bg-[var(--bg-chrome)] text-[var(--fg-muted)]"
  }
}

const AuditRowItem = memo(function AuditRowItem({
  entry,
  mounted,
}: {
  entry: AuditLogDto
  mounted: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const [copied, setCopied] = useState(false)
  const card = presentHandoffAudit(entry)
  const timeLabel = mounted
    ? new Date(entry.createdAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      })
    : "--:--:--"
  const fullTimeLabel = mounted
    ? new Date(entry.createdAt).toLocaleString()
    : "—"
  const action = entry.tool.startsWith(`${entry.actor}.`)
    ? entry.tool
    : `${entry.actor}.${entry.tool}`
  const shortTool = entry.tool.startsWith(`${entry.actor}.`)
    ? entry.tool.slice(entry.actor.length + 1)
    : entry.tool

  async function copyEntry() {
    try {
      await navigator.clipboard.writeText(
        `[${fullTimeLabel}] ${action} (${entry.status}): ${entry.summary}`
      )
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore clipboard failure in non-secure contexts.
    }
  }

  if (card.card) {
    return (
      <li>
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
    <li
      className={`rounded-md border transition-colors ${
        expanded
          ? "border-[var(--border-subtle)] bg-[var(--bg-chrome)]/80"
          : "border-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--bg-chrome)]/45"
      }`}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className={`w-full cursor-pointer px-2.5 py-2 text-left ${focusRing} rounded-md`}
      >
        <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
          <div className="flex min-w-0 items-center gap-1.5">
            {expanded ? (
              <ChevronDown
                className="size-3 shrink-0 text-[var(--fg-muted)]"
                aria-hidden
              />
            ) : (
              <ChevronRight
                className="size-3 shrink-0 text-[var(--fg-muted)]"
                aria-hidden
              />
            )}
            <span
              className={`shrink-0 rounded border px-1 py-px text-[9px] leading-none ${actorBadgeClass(entry.actor)}`}
            >
              {entry.actor}
            </span>
            <span className="truncate font-medium text-[var(--fg-ink)]">
              {shortTool}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 text-[10px] tabular-nums">
            <span className={auditStatusClass(entry.status)}>
              {entry.status}
            </span>
            <time className="text-[var(--fg-muted)]">{timeLabel}</time>
          </div>
        </div>
        {!expanded ? (
          <p className="mt-1 line-clamp-2 pl-4.5 font-mono text-[11px] leading-snug text-[var(--fg-muted)]">
            {entry.summary}
          </p>
        ) : null}
      </button>

      {expanded ? (
        <div className="border-t border-[var(--border-subtle)] px-2.5 py-2 font-mono text-[11px]">
          <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--fg-muted)]">
            <span className="break-all text-[var(--fg-ink)]">{action}</span>
            <button
              type="button"
              onClick={() => void copyEntry()}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10px] transition-colors ${
                copied
                  ? "bg-[var(--bg-surface)] text-[#28c840]"
                  : "text-[var(--fg-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--fg-ink)]"
              } ${focusRing}`}
            >
              {copied ? (
                <Check className="size-2.5 text-[#28c840]" aria-hidden />
              ) : (
                <Copy className="size-2.5" aria-hidden />
              )}
              <span>{copied ? "copied" : "copy"}</span>
            </button>
          </div>
          <p className="mt-1.5 whitespace-pre-wrap break-words leading-relaxed text-[var(--fg-ink)]">
            {entry.summary}
          </p>
          <p className="mt-1.5 text-[10px] text-[var(--fg-muted)]">
            {fullTimeLabel}
          </p>
        </div>
      ) : null}
    </li>
  )
})

export const AuditTapeSection = memo(function AuditTapeSection({
  auditLogs,
  streamState,
  mounted,
}: {
  auditLogs: AuditLogDto[]
  streamState: StreamState
  mounted: boolean
}) {
  const [filter, setFilter] = useState<AuditFilter>("all")

  const visibleLogs = useMemo(() => {
    switch (filter) {
      case "agent":
        return auditLogs.filter((entry) => entry.actor === "agent")
      case "human":
        return auditLogs.filter((entry) => entry.actor === "human")
      case "errors":
        return auditLogs.filter(
          (entry) => entry.status === "error" || entry.status === "blocked"
        )
      default:
        return auditLogs
    }
  }, [auditLogs, filter])

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="font-mono text-[11px] text-[var(--fg-muted)]">
          audit tape
        </h2>
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--fg-muted)] tabular-nums">
          <span
            className={`size-1.5 rounded-full ${streamDotClass(streamState)}`}
            aria-hidden
          />
          {streamState} · {visibleLogs.length}
        </span>
      </div>

      {auditLogs.length > 0 ? (
        <div
          className="mb-2.5 flex items-center gap-1"
          role="group"
          aria-label="Filter audit logs"
        >
          {(["all", "agent", "human", "errors"] as const).map((key) => {
            const active = filter === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`cursor-pointer rounded-full border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                  active
                    ? "border-[var(--border-strong)] bg-[var(--bg-surface)] font-medium text-[var(--fg-ink)]"
                    : "border-transparent text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
                } ${focusRing}`}
              >
                {key}
              </button>
            )
          })}
        </div>
      ) : null}

      {auditLogs.length === 0 ? (
        <p className="text-pretty text-[13px] leading-relaxed text-[var(--fg-muted)]">
          No recorded tool calls yet. Start the desktop or connect an MCP
          client.
        </p>
      ) : visibleLogs.length === 0 ? (
        <p className="py-2 font-mono text-[11px] text-[var(--fg-muted)]">
          No {filter} events recorded yet.
        </p>
      ) : (
        <ul className="space-y-1">
          {visibleLogs.map((entry) => (
            <AuditRowItem key={entry.id} entry={entry} mounted={mounted} />
          ))}
        </ul>
      )}
    </section>
  )
})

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

export const CheckpointsSection = memo(function CheckpointsSection({
  snapshots,
  maxSnapshots,
  planName,
  billingHref,
  isOwnDesktop,
  isRunning,
  mounted,
  busy,
  creatingSnapshot,
  restoringSnapshotId,
  onCreateCheckpoint,
  onRestoreCheckpoint,
  onDeleteCheckpoint,
}: {
  snapshots: SnapshotDto[]
  maxSnapshots: number
  planName: string
  billingHref: string | null
  isOwnDesktop: boolean
  isRunning: boolean
  mounted: boolean
  busy: boolean
  creatingSnapshot: boolean
  restoringSnapshotId: string | null
  onCreateCheckpoint: (name: string) => Promise<boolean>
  onRestoreCheckpoint: (snapshotId: string) => void
  onDeleteCheckpoint: (snapshotId: string) => void
}) {
  const [snapshotName, setSnapshotName] = useState("")
  const atSnapshotLimit = snapshots.length >= maxSnapshots

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const clean = snapshotName.trim()
    if (!clean) return
    const ok = await onCreateCheckpoint(clean)
    if (ok) setSnapshotName("")
  }

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="font-mono text-[11px] text-[var(--fg-muted)]">
          checkpoints
        </h2>
        <div className="flex items-baseline gap-2 font-mono text-[11px] tabular-nums">
          <span className="text-[var(--fg-muted)]">
            {snapshots.length} / {maxSnapshots}
          </span>
          {isOwnDesktop && atSnapshotLimit && billingHref ? (
            <Link
              href={billingHref}
              className={`text-[var(--accent-cobalt)] hover:underline ${focusRing}`}
            >
              upgrade
            </Link>
          ) : null}
        </div>
      </div>
      {isOwnDesktop && !atSnapshotLimit ? (
        <form
          onSubmit={handleSubmit}
          className="mb-2.5 flex items-center gap-2"
        >
          <input
            type="text"
            value={snapshotName}
            onChange={(event) => setSnapshotName(event.target.value)}
            placeholder="before risky run"
            maxLength={80}
            disabled={!isRunning || busy}
            className={`min-h-8 min-w-0 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-[11px] text-[var(--fg-ink)] outline-none focus-visible:border-[var(--accent-cobalt)] disabled:opacity-50 ${focusRing}`}
          />
          <button
            type="submit"
            disabled={!isRunning || !snapshotName.trim() || busy}
            className={`btn-aqua px-2.5 py-1 font-mono text-[11px] font-medium disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`}
          >
            {creatingSnapshot ? "saving..." : "save"}
          </button>
        </form>
      ) : null}
      {snapshots.length === 0 ? (
        <p className="text-pretty text-[13px] leading-relaxed text-[var(--fg-muted)]">
          {isRunning
            ? "Save a checkpoint before a risky run. Restore brings the system disk back. Files in /home/agent are kept as they are."
            : "Start the desktop to capture a checkpoint."}
        </p>
      ) : (
        <ul>
          {snapshots.map((snap) => (
            <SnapshotRow
              key={snap.id}
              snap={snap}
              mounted={mounted}
              own={isOwnDesktop}
              busy={busy}
              restoring={restoringSnapshotId === snap.id}
              onRestore={() => onRestoreCheckpoint(snap.id)}
              onDelete={() => onDeleteCheckpoint(snap.id)}
            />
          ))}
        </ul>
      )}
      {isOwnDesktop && atSnapshotLimit ? (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-2.5 py-2 font-mono text-[11px] text-[var(--fg-muted)]">
          <span>
            {maxSnapshots} / {maxSnapshots} used on {planName}
          </span>
          {billingHref ? (
            <Link
              href={billingHref}
              className={`btn-paper shrink-0 px-2.5 py-0.5 text-[11px] ${focusRing}`}
            >
              upgrade
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  )
})

export const McpConfigSection = memo(function McpConfigSection({
  mcpUrl,
  onCopyError,
}: {
  mcpUrl: string
  onCopyError: (message: string) => void
}) {
  const guides = useMemo(() => mcpClientGuides(mcpUrl), [mcpUrl])
  const [selectedClientId, setSelectedClientId] = useState(
    () => guides[0]?.id ?? "claude-code"
  )
  const [promptPhase, setPromptPhase] = useState<CopyPromptPhase>("idle")
  const [copiedSnippet, setCopiedSnippet] = useState(false)

  const selectedGuide = useMemo(
    () => guides.find((g) => g.id === selectedClientId) ?? guides[0],
    [guides, selectedClientId]
  )
  const primarySnippet = selectedGuide?.snippets[0] ?? {
    filename: "mcp.json",
    code: JSON.stringify(
      { mcpServers: { kompyutah: { url: mcpUrl } } },
      null,
      2
    ),
  }

  const origin = useMemo(() => {
    try {
      return new URL(mcpUrl).origin
    } catch {
      return "https://kompyutah.com"
    }
  }, [mcpUrl])

  async function handleCopyPrompt() {
    const phase = await runCopyPrompt({
      prompt: agentConnectPrompt(origin),
      writeText: (value) => navigator.clipboard.writeText(value),
      setPhase: setPromptPhase,
      schedule: (reset, delayMs) => window.setTimeout(reset, delayMs),
    })
    if (phase === "failed") {
      onCopyError("Could not write to clipboard. Copy from /docs instead.")
    }
  }

  async function handleCopySnippet() {
    try {
      await navigator.clipboard.writeText(primarySnippet.code)
      setCopiedSnippet(true)
      window.setTimeout(() => setCopiedSnippet(false), 2000)
    } catch {
      onCopyError("Could not write to clipboard. Copy the snippet manually.")
    }
  }

  return (
    <section className="space-y-3.5">
      <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-chrome)] p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-medium text-[var(--fg-ink)]">
            agent setup prompt
          </span>
          <Link
            href="/docs"
            className={`inline-flex items-center gap-1 font-mono text-[10px] text-[var(--accent-cobalt)] hover:underline ${focusRing}`}
          >
            <span>all docs</span>
            <ExternalLink className="size-2.5" aria-hidden />
          </Link>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-[var(--fg-muted)]">
          Paste into Claude Code, Codex, or Cursor to auto-configure MCP and
          sign in via browser OAuth.
        </p>
        <button
          type="button"
          onClick={handleCopyPrompt}
          className={`btn-aqua mt-2.5 inline-flex w-full items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium ${focusRing}`}
        >
          {promptPhase === "copied" ? (
            <Check className="size-3.5" aria-hidden />
          ) : null}
          <span>{copyPromptLabel(promptPhase)}</span>
        </button>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor="mcp-client-select"
            className="font-mono text-[11px] text-[var(--fg-muted)]"
          >
            manual client setup
          </label>
          <span className="font-mono text-[10px] text-[var(--fg-muted)]">
            browser sign-in
          </span>
        </div>
        <Select
          value={selectedGuide?.id ?? ""}
          onValueChange={(value) => {
            if (!value) return
            setSelectedClientId(value)
            setCopiedSnippet(false)
          }}
        >
          <SelectTrigger
            id="mcp-client-select"
            className="mb-2 w-full border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono text-[11px] text-[var(--fg-ink)]"
          >
            <SelectValue>
              {selectedGuide
                ? `${selectedGuide.name} (${selectedGuide.lab})`
                : "Select client"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="start">
            {guides.map((guide) => (
              <SelectItem
                key={guide.id}
                value={guide.id}
                className="font-mono text-[11px]"
              >
                {guide.name} ({guide.lab})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-chrome)]">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-3 py-1.5">
            <span className="truncate font-mono text-[11px] text-[var(--fg-muted)]">
              {primarySnippet.filename}
            </span>
            <button
              type="button"
              onClick={handleCopySnippet}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] transition-colors ${
                copiedSnippet
                  ? "bg-[var(--bg-surface)] text-[#28c840]"
                  : "text-[var(--fg-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--fg-ink)]"
              } ${focusRing}`}
            >
              {copiedSnippet ? (
                <Check className="size-3 text-[#28c840]" aria-hidden />
              ) : (
                <Copy className="size-3" aria-hidden />
              )}
              <span>{copiedSnippet ? "copied" : "copy"}</span>
            </button>
          </div>
          <pre className="whitespace-pre-wrap break-all bg-[var(--bg-paper)] p-3 font-mono text-[11px] leading-relaxed text-[var(--fg-ink)]">
            <code>{primarySnippet.code}</code>
          </pre>
        </div>

        {selectedGuide ? (
          <div className="mt-2 space-y-1 text-[11px] leading-relaxed text-[var(--fg-muted)]">
            <p>{selectedGuide.steps[0] ?? selectedGuide.summary}</p>
            <div className="flex items-center justify-between pt-0.5 font-mono text-[10px]">
              <Link
                href={`/docs#${selectedGuide.id}`}
                className={`text-[var(--accent-cobalt)] hover:underline ${focusRing}`}
              >
                full {selectedGuide.name} guide
              </Link>
              <a
                href={selectedGuide.docsUrl}
                target="_blank"
                rel="noreferrer"
                className={`inline-flex items-center gap-1 text-[var(--fg-muted)] hover:text-[var(--fg-ink)] ${focusRing}`}
              >
                <span>official docs</span>
                <ExternalLink className="size-2.5" aria-hidden />
              </a>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
})

export const MachineSpecsSection = memo(function MachineSpecsSection({
  planName,
  mcpCallsToday,
  dailyMcpCallsLimit,
  takeoverActive,
  takeoverByName,
  sandboxId,
  formattedLastActive,
  imageVersion,
  updateAvailable,
  onOpenUpgrade,
}: {
  planName: string
  mcpCallsToday: number
  dailyMcpCallsLimit: number | null
  takeoverActive: boolean
  takeoverByName: string | null
  sandboxId: string | null
  formattedLastActive: string
  imageVersion?: string | null
  updateAvailable?: boolean
  onOpenUpgrade?: () => void
}) {
  return (
    <section>
      <h2 className="mb-2 font-mono text-[11px] text-[var(--fg-muted)]">
        machine
      </h2>
      <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 font-mono text-[11px]">
        <dt className="text-[var(--fg-muted)]">plan</dt>
        <dd className="text-right text-[var(--fg-ink)]">
          {planName.toLowerCase()}
        </dd>
        <dt className="text-[var(--fg-muted)]">mcp today</dt>
        <dd className="text-right text-[var(--fg-ink)] tabular-nums">
          {dailyMcpCallsLimit !== null
            ? `${mcpCallsToday} / ${dailyMcpCallsLimit}`
            : `${mcpCallsToday} · unlimited`}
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
            ? `human · ${takeoverByName ?? "owner"}`
            : "agent enabled"}
        </dd>
        <dt className="text-[var(--fg-muted)]">sandbox</dt>
        <dd className="truncate text-right text-[var(--fg-ink)]">
          {sandboxId ?? "not provisioned"}
        </dd>
        {imageVersion ? (
          <>
            <dt className="text-[var(--fg-muted)]">version</dt>
            <dd className="flex items-center justify-end gap-2 text-right text-[var(--fg-ink)]">
              <span>v{imageVersion}</span>
              {updateAvailable && onOpenUpgrade ? (
                <button
                  type="button"
                  onClick={onOpenUpgrade}
                  className={`cursor-pointer text-[var(--accent-cobalt)] hover:underline ${focusRing}`}
                >
                  update
                </button>
              ) : null}
            </dd>
          </>
        ) : null}
        <dt className="text-[var(--fg-muted)]">last active</dt>
        <dd className="text-right text-[var(--fg-ink)]">
          {formattedLastActive}
        </dd>
      </dl>
    </section>
  )
})

const INSPECTOR_TABS: { id: InspectorTab; label: string }[] = [
  { id: "activity", label: "activity" },
  { id: "checkpoints", label: "checkpoints" },
  { id: "connect", label: "connect" },
]

export const DesktopInspector = memo(function DesktopInspector({
  className = "",
  auditLogs,
  streamState,
  mounted,
  snapshots,
  maxSnapshots,
  planId,
  planName,
  mcpCallsToday,
  dailyMcpCallsLimit,
  billingHref,
  isOwnDesktop,
  isRunning,
  busy,
  creatingSnapshot,
  restoringSnapshotId,
  mcpUrl,
  takeoverActive,
  takeoverByName,
  sandboxId,
  formattedLastActive,
  imageVersion,
  updateAvailable,
  onOpenUpgrade,
  onCreateCheckpoint,
  onRestoreCheckpoint,
  onDeleteCheckpoint,
  onCopyError,
}: {
  className?: string
  auditLogs: AuditLogDto[]
  streamState: StreamState
  mounted: boolean
  snapshots: SnapshotDto[]
  maxSnapshots: number
  planId: string
  planName: string
  mcpCallsToday: number
  dailyMcpCallsLimit: number | null
  billingHref: string | null
  isOwnDesktop: boolean
  isRunning: boolean
  busy: boolean
  creatingSnapshot: boolean
  restoringSnapshotId: string | null
  mcpUrl: string
  takeoverActive: boolean
  takeoverByName: string | null
  sandboxId: string | null
  formattedLastActive: string
  imageVersion?: string | null
  updateAvailable?: boolean
  onOpenUpgrade?: () => void
  onCreateCheckpoint: (name: string) => Promise<boolean>
  onRestoreCheckpoint: (snapshotId: string) => void
  onDeleteCheckpoint: (snapshotId: string) => void
  onCopyError: (message: string) => void
}) {
  const [activeTab, setActiveTab] = useState<InspectorTab>("activity")

  const footerCalls =
    dailyMcpCallsLimit !== null
      ? `${mcpCallsToday}/${dailyMcpCallsLimit} mcp`
      : `${mcpCallsToday} mcp`
  const footerControl = takeoverActive ? "human" : "agent"

  return (
    <aside
      className={`os-window flex flex-col overflow-hidden lg:sticky lg:top-4 lg:h-[calc(100svh-5.25rem)] lg:min-h-[540px] ${className}`}
    >
      <div
        className="os-titlebar flex shrink-0 items-center gap-1 px-2.5 py-2"
        role="tablist"
        aria-label="Desktop inspector"
      >
        {INSPECTOR_TABS.map((tab) => {
          const selected = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                selected
                  ? "bg-[var(--bg-surface)] text-[var(--fg-ink)] shadow-xs ring-1 ring-[var(--border-subtle)]"
                  : "text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
              } ${focusRing}`}
            >
              {tab.id === "activity" ? (
                <span
                  className={`size-1.5 shrink-0 rounded-full ${streamDotClass(streamState)}`}
                  aria-hidden
                />
              ) : null}
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
        {activeTab === "activity" ? (
          <AuditTapeSection
            auditLogs={auditLogs}
            streamState={streamState}
            mounted={mounted}
          />
        ) : null}

        {activeTab === "checkpoints" ? (
          <CheckpointsSection
            snapshots={snapshots}
            maxSnapshots={maxSnapshots}
            planName={planName}
            billingHref={billingHref}
            isOwnDesktop={isOwnDesktop}
            isRunning={isRunning}
            mounted={mounted}
            busy={busy}
            creatingSnapshot={creatingSnapshot}
            restoringSnapshotId={restoringSnapshotId}
            onCreateCheckpoint={onCreateCheckpoint}
            onRestoreCheckpoint={onRestoreCheckpoint}
            onDeleteCheckpoint={onDeleteCheckpoint}
          />
        ) : null}

        {activeTab === "connect" ? (
          <div className="space-y-4">
            {isOwnDesktop ? (
              <McpConfigSection mcpUrl={mcpUrl} onCopyError={onCopyError} />
            ) : null}
            <MachineSpecsSection
              planName={planName}
              mcpCallsToday={mcpCallsToday}
              dailyMcpCallsLimit={dailyMcpCallsLimit}
              takeoverActive={takeoverActive}
              takeoverByName={takeoverByName}
              sandboxId={sandboxId}
              formattedLastActive={formattedLastActive}
              imageVersion={imageVersion}
              updateAvailable={updateAvailable}
              onOpenUpgrade={onOpenUpgrade}
            />
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-3 py-2 font-mono text-[11px] text-[var(--fg-muted)]">
        <span className="truncate tabular-nums">
          {planName.toLowerCase()} · {footerCalls} · {footerControl}
        </span>
        {billingHref ? (
          <Link
            href={billingHref}
            className={`shrink-0 text-[var(--accent-cobalt)] hover:underline ${focusRing}`}
          >
            {planId === "free" ? "upgrade" : "billing"}
          </Link>
        ) : null}
      </div>
    </aside>
  )
})
