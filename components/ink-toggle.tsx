"use client"

import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { useEffect, useState } from "react"

export function usePaperInk() {
  const { resolvedTheme, setTheme } = useTheme()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setReady(true)
  }, [])

  const ink = ready && resolvedTheme === "dark"

  return {
    ink,
    dataInk: ink ? ("ink" as const) : ("paper" as const),
    toggle: () => setTheme(ink ? "light" : "dark"),
  }
}

export function InkToggle() {
  const { ink, toggle } = usePaperInk()

  return (
    <button
      type="button"
      title={ink ? "Switch to paper mode" : "Switch to ink mode"}
      aria-label={ink ? "Switch to paper mode" : "Switch to ink mode"}
      aria-pressed={ink}
      onClick={toggle}
      className="relative flex size-6 items-center justify-center rounded-md text-[var(--fg-muted)] transition-colors before:absolute before:-inset-2.5 before:content-[''] hover:bg-[var(--bg-chrome)] hover:text-[var(--fg-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)] sm:before:hidden"
    >
      {ink ? (
        <Sun className="size-3.5" aria-hidden />
      ) : (
        <Moon className="size-3.5" aria-hidden />
      )}
    </button>
  )
}
