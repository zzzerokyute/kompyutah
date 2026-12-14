"use client"

import { Check, Copy } from "lucide-react"
import { useState } from "react"

export function CopySnippet({
  filename,
  code,
}: {
  filename: string
  code: string
}) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="os-window overflow-hidden">
      <div className="os-titlebar flex items-center justify-between gap-3 px-3 py-2">
        <span className="truncate font-mono text-[11px] text-[var(--fg-muted)]">
          {filename}
        </span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--fg-ink)]"
        >
          {copied ? (
            <Check className="size-3 text-[#28c840]" aria-hidden />
          ) : (
            <Copy className="size-3" aria-hidden />
          )}
          <span>{copied ? "copied" : "copy"}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[12px] leading-relaxed text-[var(--fg-ink)]">
        <code>{code}</code>
      </pre>
    </div>
  )
}
