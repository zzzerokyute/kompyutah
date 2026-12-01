import Link from "next/link"
import type { ReactNode } from "react"

import { cn } from "cn"

export const productNavLink =
  "text-[var(--fg-muted)] transition-colors hover:text-[var(--fg-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)]"

export const productIconButton =
  "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-chrome)] hover:text-[var(--fg-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)]"

export function ProductHeader({
  meta,
  children,
  className,
}: {
  meta?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <header className="sticky top-0 z-40 h-9 border-b border-[var(--border-subtle)] bg-[var(--bg-paper)]/85 backdrop-blur-md">
      <div
        className={cn(
          "mx-auto flex h-full max-w-7xl items-center justify-between gap-3 px-4 text-xs sm:px-6",
          className
        )}
      >
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href="/"
            className="shrink-0 font-semibold tracking-tight text-[var(--fg-ink)] transition-opacity hover:opacity-75"
          >
            kompyutah
          </Link>
          {meta}
        </div>
        <div className="flex shrink-0 items-center gap-3 sm:gap-4">
          {children}
        </div>
      </div>
    </header>
  )
}
