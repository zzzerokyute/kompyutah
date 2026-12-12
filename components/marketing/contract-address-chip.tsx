"use client"

import { Check, Copy } from "lucide-react"
import { useState } from "react"

import { useSketchToast } from "@/components/marketing/shell"
import { TOKEN_CONTRACT_ADDRESS } from "@/lib/token"

function shortContractAddress(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-5)}`
}

export function ContractAddressChip({ full = false }: { full?: boolean }) {
  const toast = useSketchToast()
  const [copied, setCopied] = useState(false)

  async function copyContractAddress() {
    try {
      await navigator.clipboard.writeText(TOKEN_CONTRACT_ADDRESS)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast("Copy manually", TOKEN_CONTRACT_ADDRESS)
    }
  }

  return (
    <div className="inline-flex max-w-full items-stretch overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_2px_5px_rgba(22,27,34,0.07)]">
      <button
        type="button"
        onClick={copyContractAddress}
        className="inline-flex min-w-0 cursor-pointer items-center gap-2 px-3 py-1.5"
        aria-label="Copy contract address"
      >
        <span className="shrink-0 text-[10px] font-semibold tracking-widest text-[var(--fg-muted)] uppercase">
          CA
        </span>
        {full ? (
          <span className="font-mono text-[11px] break-all text-left text-[var(--fg-ink)]">
            {TOKEN_CONTRACT_ADDRESS}
          </span>
        ) : (
          <>
            <span className="font-mono text-[11px] whitespace-nowrap text-[var(--fg-ink)] sm:hidden">
              {shortContractAddress(TOKEN_CONTRACT_ADDRESS)}
            </span>
            <span className="hidden font-mono text-[11px] whitespace-nowrap text-[var(--fg-ink)] sm:inline">
              {TOKEN_CONTRACT_ADDRESS}
            </span>
          </>
        )}
      </button>
      <button
        type="button"
        onClick={copyContractAddress}
        aria-label={copied ? "Copied" : "Copy contract address"}
        className="inline-flex shrink-0 cursor-pointer items-center gap-1 border-l border-[var(--border-subtle)] px-2.5 font-mono text-[11px] text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-chrome)] hover:text-[var(--fg-ink)]"
      >
        {copied ? (
          <Check className="size-3 text-[#28c840]" aria-hidden />
        ) : (
          <Copy className="size-3" aria-hidden />
        )}
        <span>{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
  )
}
