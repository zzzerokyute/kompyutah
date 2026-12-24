"use client"

import { ChevronRight } from "lucide-react"
import type { ReactNode } from "react"

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)]"

export function RailFold({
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
