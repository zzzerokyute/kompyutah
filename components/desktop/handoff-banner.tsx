"use client"

import type { HandoffState } from "@/lib/handoff"

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)]"

export function HandoffBanner({
  handoff,
  controlling,
  busy,
  canTakeControl,
  declineNote,
  onDeclineNote,
  onTakeControl,
  onDone,
  onDecline,
  alerts,
  onEnableAlerts,
}: {
  handoff: Extract<HandoffState, { phase: "open" }>
  controlling: boolean
  busy: boolean
  canTakeControl: boolean
  declineNote: string
  onDeclineNote: (value: string) => void
  onTakeControl: () => void
  onDone: () => void
  onDecline: () => void
  alerts: NotificationPermission | "unsupported"
  onEnableAlerts: () => void
}) {
  return (
    <div className="absolute inset-x-0 top-0 z-20 border-b border-[var(--accent-pen)] bg-[var(--bg-paper)]/95 px-3.5 py-3 text-[var(--fg-ink)] backdrop-blur-sm">
      <p className="font-mono text-[11px] text-[var(--accent-pen)]">handoff</p>
      <p className="mt-1 text-sm font-medium">{handoff.headline}</p>
      {handoff.activity ? (
        <p className="mt-1 font-mono text-[11px] text-[var(--fg-muted)]">
          doing {handoff.activity}
        </p>
      ) : null}
      {handoff.deadlineLabel ? (
        <p className="mt-1 font-mono text-[11px] text-[var(--fg-muted)]">
          {handoff.deadlineLabel}
        </p>
      ) : null}
      {handoff.secretNote ? (
        <p className="mt-2 text-xs leading-relaxed text-[var(--fg-muted)]">
          {handoff.secretNote}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {canTakeControl && !controlling ? (
          <button
            type="button"
            disabled={busy}
            onClick={onTakeControl}
            className={`btn-aqua inline-flex min-h-9 items-center px-3 font-mono text-[11px] font-medium disabled:opacity-50 ${focusRing}`}
          >
            Take control
          </button>
        ) : null}
        <button
          type="button"
          disabled={busy}
          onClick={onDone}
          className={`btn-paper inline-flex min-h-9 items-center px-3 font-mono text-[11px] font-medium disabled:opacity-50 ${focusRing}`}
        >
          Done, hand back
        </button>
        {alerts === "default" ? (
          <button
            type="button"
            onClick={onEnableAlerts}
            className={`font-mono text-[11px] text-[var(--fg-muted)] underline-offset-4 hover:underline ${focusRing}`}
          >
            alert me if this tab is hidden
          </button>
        ) : null}
      </div>
      <form
        className="mt-2 flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          onDecline()
        }}
      >
        <label className="sr-only" htmlFor={`decline-${handoff.notice.id}`}>
          Why you cannot do this
        </label>
        <input
          id={`decline-${handoff.notice.id}`}
          value={declineNote}
          onChange={(event) => onDeclineNote(event.target.value)}
          placeholder="optional reason for the agent"
          className={`min-h-9 min-w-0 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-mono text-[11px] text-[var(--fg-ink)] ${focusRing}`}
        />
        <button
          type="submit"
          disabled={busy}
          className={`inline-flex min-h-9 items-center font-mono text-[11px] text-[var(--accent-crimson)] disabled:opacity-50 ${focusRing}`}
        >
          Can&apos;t do this
        </button>
      </form>
    </div>
  )
}
