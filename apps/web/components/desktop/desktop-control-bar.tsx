"use client"

import { Eye, MousePointerClick } from "lucide-react"
import { memo } from "react"

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)]"

type DesktopControlBarProps = {
  isControlling: boolean
  canTakeControl: boolean
  busy: boolean
  takeoverActive: boolean
  takeoverByName?: string | null
  onToggleControl: () => void
}

/**
 * Floating bottom bezel pill for switching between watch-only mode and
 * interactive desktop control.
 */
export const DesktopControlBar = memo(function DesktopControlBar({
  isControlling,
  canTakeControl,
  busy,
  takeoverActive,
  takeoverByName,
  onToggleControl,
}: DesktopControlBarProps) {
  return (
    <div className="flex items-center justify-center border-t border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-4 py-3">
      <div
        className={`inline-flex items-center gap-2 rounded-full bg-[var(--bg-surface)] pl-3.5 text-xs font-medium text-[var(--fg-ink)] shadow-[var(--window-shadow)] ring-1 ring-[var(--border-subtle)] ${
          canTakeControl ? "p-1" : "py-1.5 pr-3.5"
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          {isControlling ? (
            <>
              <MousePointerClick
                className="size-3.5 text-[var(--accent-cobalt)]"
                aria-hidden
              />
              <span className="text-[var(--fg-ink)]">In control</span>
            </>
          ) : (
            <>
              <Eye className="size-3.5 text-[var(--fg-muted)]" aria-hidden />
              <span className="text-[var(--fg-ink)]">Watching</span>
              {takeoverActive && takeoverByName ? (
                <span className="max-w-[140px] truncate text-[var(--fg-muted)]">
                  · {takeoverByName} in control
                </span>
              ) : null}
            </>
          )}
        </span>

        {canTakeControl ? (
          <button
            type="button"
            disabled={busy}
            aria-pressed={isControlling}
            onClick={onToggleControl}
            className={`px-3.5 py-1.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50 ${focusRing} ${
              isControlling ? "btn-paper" : "btn-aqua"
            }`}
          >
            {isControlling
              ? busy
                ? "Releasing..."
                : "Release control"
              : busy
                ? "Taking control..."
                : "Take control"}
          </button>
        ) : null}
      </div>
    </div>
  )
})
