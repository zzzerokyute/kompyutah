"use client"

import { Eye, MousePointerClick } from "lucide-react"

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
export function DesktopControlBar({
  isControlling,
  canTakeControl,
  busy,
  takeoverActive,
  takeoverByName,
  onToggleControl,
}: DesktopControlBarProps) {
  return (
    <div className="flex items-center justify-center bg-neutral-950 px-4 py-3">
      <div
        className={`inline-flex items-center gap-2 rounded-full bg-white pl-3.5 text-xs font-medium text-neutral-700 shadow-[0_4px_20px_rgba(0,0,0,0.4)] ring-1 ring-black/10 ${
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
              <span className="text-neutral-900">In control</span>
            </>
          ) : (
            <>
              <Eye className="size-3.5 text-neutral-500" aria-hidden />
              <span className="text-neutral-700">Watching</span>
              {takeoverActive && takeoverByName ? (
                <span className="max-w-[140px] truncate text-neutral-400">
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
            className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)] disabled:cursor-not-allowed disabled:opacity-50 ${
              isControlling
                ? "bg-[var(--accent-cobalt)] hover:opacity-90"
                : "bg-neutral-900 hover:bg-neutral-800"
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
}
