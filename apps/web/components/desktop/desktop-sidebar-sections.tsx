"use client"

import { Check, Copy, RotateCcw, Trash2 } from "lucide-react"
import Link from "next/link"
import { memo, useMemo, useState } from "react"

import { RailFold } from "@/components/desktop/rail-fold"
import { presentHandoffAudit } from "@/lib/handoff"
import type { AuditLogDto, SnapshotDto } from "@/server/routes/desktop/model"

export type StreamState = "live" | "connecting" | "paused"

const AUDIT_PREVIEW = 3
const SNAPSHOT_PREVIEW = 1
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

export const AuditTapeSection = memo(function AuditTapeSection({
  auditLogs,
  streamState,
  mounted,
}: {
  auditLogs: AuditLogDto[]
  streamState: StreamState
  mounted: boolean
}) {
  return (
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
          {streamState} · {auditLogs.length}
        </span>
      </div>
      {auditLogs.length === 0 ? (
        <p className="text-pretty text-[13px] leading-relaxed text-[var(--fg-muted)]">
          No recorded tool calls yet. Start the desktop or connect an MCP
          client.
        </p>
      ) : (
        <>
          <ul>
            {auditLogs.slice(0, AUDIT_PREVIEW).map((entry) => (
              <AuditRowItem key={entry.id} entry={entry} mounted={mounted} />
            ))}
          </ul>
          {auditLogs.length > AUDIT_PREVIEW ? (
            <RailFold
              label="earlier"
              meta={String(auditLogs.length - AUDIT_PREVIEW)}
            >
              <ul>
                {auditLogs.slice(AUDIT_PREVIEW).map((entry) => (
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
    <section className="mt-3 border-t border-[var(--border-subtle)] pt-3">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="font-mono text-[11px] text-[var(--fg-muted)]">
          checkpoints
        </h2>
        <span className="font-mono text-[11px] text-[var(--fg-muted)] tabular-nums">
          {snapshots.length}/{maxSnapshots}
        </span>
      </div>
      {isOwnDesktop ? (
        <form onSubmit={handleSubmit} className="mb-2 flex items-center gap-2">
          <input
            type="text"
            value={snapshotName}
            onChange={(event) => setSnapshotName(event.target.value)}
            placeholder="before risky run"
            maxLength={80}
            disabled={!isRunning || atSnapshotLimit || busy}
            className={`min-h-8 min-w-0 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-[11px] text-[var(--fg-ink)] outline-none focus-visible:border-[var(--accent-cobalt)] disabled:opacity-50 ${focusRing}`}
          />
          <button
            type="submit"
            disabled={
              !isRunning || atSnapshotLimit || !snapshotName.trim() || busy
            }
            className={`btn-aqua px-2.5 py-1 font-mono text-[11px] font-medium disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`}
          >
            {creatingSnapshot ? "saving..." : "save"}
          </button>
        </form>
      ) : null}
      {isOwnDesktop && atSnapshotLimit ? (
        <p className="mb-2 text-pretty font-mono text-[11px] text-[var(--accent-crimson)]">
          Limit reached on {planName}.
          {billingHref ? (
            <>
              {" "}
              <Link href={billingHref} className={`underline ${focusRing}`}>
                Upgrade for more checkpoints
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
      {snapshots.length === 0 ? (
        <p className="text-pretty text-[13px] leading-relaxed text-[var(--fg-muted)]">
          {isRunning
            ? "Save a checkpoint before a risky run. Restore brings the VM disk and memory back."
            : "Start the desktop to capture a checkpoint."}
        </p>
      ) : (
        <ul>
          {snapshots.slice(0, SNAPSHOT_PREVIEW).map((snap) => (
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
      {snapshots.length > SNAPSHOT_PREVIEW ? (
        <RailFold
          label="older"
          meta={String(snapshots.length - SNAPSHOT_PREVIEW)}
        >
          <ul>
            {snapshots.slice(SNAPSHOT_PREVIEW).map((snap) => (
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
        </RailFold>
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
  const [copiedMcp, setCopiedMcp] = useState(false)

  const mcpSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            kompyutah: {
              url: mcpUrl,
            },
          },
        },
        null,
        2
      ),
    [mcpUrl]
  )

  async function copyMcpJson() {
    try {
      await navigator.clipboard.writeText(mcpSnippet)
      setCopiedMcp(true)
      window.setTimeout(() => setCopiedMcp(false), 2000)
    } catch {
      onCopyError("Could not write to clipboard. Copy the snippet manually.")
    }
  }

  return (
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
            className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] transition-colors ${
              copiedMcp
                ? "bg-[var(--bg-surface)] text-[#28c840]"
                : "text-[var(--fg-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--fg-ink)]"
            } ${focusRing}`}
          >
            {copiedMcp ? (
              <Check className="size-3 text-[#28c840]" aria-hidden />
            ) : (
              <Copy className="size-3" aria-hidden />
            )}
            <span>{copiedMcp ? "copied" : "copy"}</span>
          </button>
        </div>
        <pre className="whitespace-pre-wrap break-all bg-[var(--bg-paper)] p-3 font-mono text-[11px] leading-relaxed text-[var(--fg-ink)]">
          <code>{mcpSnippet}</code>
        </pre>
      </div>
    </RailFold>
  )
})
