"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Globe,
  Info,
  KeyRound,
  Plus,
  Search,
  Terminal,
  Trash2,
  Wallet,
  X,
} from "lucide-react"
import { formatEther, parseEther } from "viem"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SETTINGS_BILLING_ENABLED } from "@/lib/settings-billing"
import {
  deleteConfirmation,
  deleteVaultItem,
  isDeleteConfirmed,
  labelOrDefault,
  parseChainId,
} from "@/components/vault/vault-item-rules"

type VaultAccessPolicy = "auto" | "approve"
type VaultItemKind = "env_secret" | "login" | "wallet"

type PublicVaultItem =
  | {
      id: string
      kind: "env_secret"
      envName: string
      label: string
      hints: string | null
      accessPolicy: VaultAccessPolicy
      lastUsedAt: string | null
      createdAt: string
      updatedAt: string
    }
  | {
      id: string
      kind: "login"
      websites: string[]
      username: string | null
      label: string
      hints: string | null
      accessPolicy: VaultAccessPolicy
      lastUsedAt: string | null
      createdAt: string
      updatedAt: string
    }
  | {
      id: string
      kind: "wallet"
      address: string
      chainFamily: "evm"
      allowedChains: number[]
      maxTxValueWei: string | null
      dailySpendLimitWei: string | null
      label: string
      hints: string | null
      accessPolicy: VaultAccessPolicy
      lastUsedAt: string | null
      createdAt: string
      updatedAt: string
    }

type VaultListPayload = {
  items: PublicVaultItem[]
  counts: { all: number; login: number; wallet: number; env_secret: number }
  planName: string
  maxVaultItems: number
  remainingSlots: number
}

const CHAIN_PRESETS = [
  { id: 4663, label: "Robinhood (4663)" },
  { id: 8453, label: "Base (8453)" },
  { id: 84532, label: "Base Sepolia (84532)" },
  { id: 1, label: "Ethereum (1)" },
  { id: 11155111, label: "Sepolia (11155111)" },
]

const inputClass =
  "h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--fg-ink)] placeholder:text-[var(--fg-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)]"

const labelClass = "block text-xs font-medium text-[var(--fg-ink)]"
const hintClass = "text-xs text-[var(--fg-muted)]"

function shortAddress(address: string): string {
  if (address.length < 12) return address
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

function weiToEthInput(wei: string | null): string {
  if (!wei) return ""
  try {
    return formatEther(BigInt(wei))
  } catch {
    return ""
  }
}

function ethInputToWei(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  return parseEther(trimmed).toString()
}

export function VaultSettings() {
  const [data, setData] = useState<VaultListPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<"all" | VaultItemKind>("all")
  const [search, setSearch] = useState("")
  const [searchOpen, setSearchOpen] = useState(false)
  const [createKind, setCreateKind] = useState<VaultItemKind | null>(null)
  const [editing, setEditing] = useState<PublicVaultItem | null>(null)
  const [createdWalletAddress, setCreatedWalletAddress] = useState<
    string | null
  >(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/vault", { cache: "no-store" })
      const body = (await res.json()) as VaultListPayload & { message?: string }
      if (!res.ok) {
        setError(body.message || "Could not load Vault items.")
        setData(null)
      } else {
        setData(body)
      }
    } catch {
      setError("Could not reach the Vault service.")
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filteredItems = useMemo(() => {
    const items = data?.items ?? []
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (filter !== "all" && item.kind !== filter) return false
      if (!q) return true
      if (item.label.toLowerCase().includes(q)) return true
      if (item.hints?.toLowerCase().includes(q)) return true
      if (item.kind === "env_secret") {
        return item.envName.toLowerCase().includes(q)
      }
      if (item.kind === "login") {
        return (
          item.websites.some((w) => w.toLowerCase().includes(q)) ||
          (item.username?.toLowerCase().includes(q) ?? false)
        )
      }
      return item.address.toLowerCase().includes(q)
    })
  }, [data, filter, search])

  const counts = data?.counts ?? {
    all: 0,
    login: 0,
    wallet: 0,
    env_secret: 0,
  }
  const atLimit = data ? data.counts.all >= data.maxVaultItems : false

  function copyValue(key: string, value: string) {
    void navigator.clipboard.writeText(value)
    setCopiedKey(key)
    setTimeout(() => {
      setCopiedKey((current) => (current === key ? null : current))
    }, 1500)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--fg-ink)]">
            Vault
          </h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            Store write-only secrets, website logins, and agent wallets. Agents
            use them blindly without ever seeing plaintext values.
          </p>
        </div>
        {data ? (
          <div className="flex shrink-0 items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 font-mono text-[11px] whitespace-nowrap text-[var(--fg-muted)]">
            <span>
              {data.counts.all} / {data.maxVaultItems} on {data.planName}
            </span>
            {atLimit && SETTINGS_BILLING_ENABLED ? (
              <Link
                href="/settings/billing"
                className="font-medium text-[var(--accent-cobalt)] hover:underline"
              >
                upgrade
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ["all", "All", counts.all],
                ["login", "Logins", counts.login],
                ["wallet", "Wallets", counts.wallet],
                ["env_secret", "Env secrets", counts.env_secret],
              ] as const
            ).map(([id, title, count]) => {
              const active = filter === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "bg-[var(--bg-chrome)] text-[var(--fg-ink)] ring-1 ring-[var(--border-subtle)]"
                      : "text-[var(--fg-muted)] hover:bg-[var(--bg-chrome)]/60 hover:text-[var(--fg-ink)]"
                  }`}
                >
                  <span>{title}</span>
                  <span className="font-mono text-[11px] opacity-75">
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-label={searchOpen ? "Close search" : "Search vault"}
              aria-pressed={searchOpen || search.length > 0}
              onClick={() => {
                if (searchOpen && !search) {
                  setSearchOpen(false)
                } else {
                  setSearchOpen(true)
                }
              }}
              className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)] ${
                searchOpen || search.length > 0
                  ? "border-[var(--accent-cobalt)]/50 bg-[var(--bg-chrome)] text-[var(--fg-ink)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--fg-muted)] hover:bg-[var(--bg-chrome)]/60 hover:text-[var(--fg-ink)]"
              }`}
            >
              <Search className="size-3.5" aria-hidden />
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger
                disabled={atLimit || Boolean(error)}
                className="btn-aqua inline-flex h-9 shrink-0 items-center gap-1.5 px-3.5 text-xs font-medium whitespace-nowrap disabled:opacity-50"
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Add item</span>
                <ChevronDown className="size-3.5 opacity-80" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => setCreateKind("env_secret")}>
                  <Terminal className="size-4" aria-hidden />
                  <span>Environment secret</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setCreateKind("login")}>
                  <KeyRound className="size-4" aria-hidden />
                  <span>Website login</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setCreateKind("wallet")}>
                  <Wallet className="size-4" aria-hidden />
                  <span>Crypto wallet</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {searchOpen || search.length > 0 ? (
          <div className="flex h-10 items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 transition-colors focus-within:border-[var(--accent-cobalt)]">
            <Search
              className="size-4 shrink-0 text-[var(--fg-muted)]"
              aria-hidden
            />
            <input
              autoFocus
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setSearch("")
                  setSearchOpen(false)
                }
              }}
              placeholder="Search vault by label, variable, host, or address..."
              className="h-full min-w-0 flex-1 bg-transparent text-sm text-[var(--fg-ink)] outline-none placeholder:text-[var(--fg-muted)]"
            />
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearch("")
                setSearchOpen(false)
              }}
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-chrome)] hover:text-[var(--fg-ink)]"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-[var(--accent-crimson)]/40 bg-[var(--bg-surface)] p-4 text-sm text-[var(--accent-crimson)]">
          {error}
        </div>
      ) : loading ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--fg-muted)]">
          Loading vault…
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
          <p className="text-sm font-medium text-[var(--fg-ink)]">
            {search
              ? "No matching vault items"
              : filter === "all"
                ? "Your Vault is empty"
                : `No ${filter === "env_secret" ? "env secrets" : filter === "login" ? "logins" : "wallets"} yet`}
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            Use Add item to save an API key, website login, or EVM agent wallet.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {filteredItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setEditing(item)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-chrome)]/60"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--fg-muted)]">
                {item.kind === "env_secret" ? (
                  <Terminal className="size-4" aria-hidden />
                ) : item.kind === "login" ? (
                  <Globe className="size-4" aria-hidden />
                ) : (
                  <Wallet className="size-4" aria-hidden />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium text-[var(--fg-ink)]">
                    {item.label}
                  </p>
                  {item.accessPolicy === "approve" ? (
                    <span className="shrink-0 rounded border border-[var(--accent-cobalt)]/35 bg-[var(--accent-cobalt)]/10 px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-cobalt)]">
                      ask
                    </span>
                  ) : null}
                </div>
                <p className="truncate font-mono text-xs text-[var(--fg-muted)]">
                  {item.kind === "env_secret"
                    ? item.envName
                    : item.kind === "login"
                      ? [
                          item.websites[0],
                          item.websites.length > 1
                            ? `+${item.websites.length - 1}`
                            : null,
                          item.username,
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : `${shortAddress(item.address)} · chains ${item.allowedChains.join(", ")}`}
                </p>
              </div>

              {item.kind === "wallet" ? (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(event) => {
                    event.stopPropagation()
                    copyValue(item.id, item.address)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault()
                      event.stopPropagation()
                      copyValue(item.id, item.address)
                    }
                  }}
                  title="Copy wallet address"
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
                >
                  {copiedKey === item.id ? (
                    <Check className="size-3.5 text-[var(--accent-cobalt)]" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                </span>
              ) : null}

              <ChevronRight
                className="size-4 shrink-0 text-[var(--fg-muted)]"
                aria-hidden
              />
            </button>
          ))}
        </div>
      )}

      {createKind ? (
        <VaultItemDialog
          mode="create"
          kind={createKind}
          onClose={() => setCreateKind(null)}
          onSaved={async (saved) => {
            setCreateKind(null)
            if (saved.kind === "wallet") {
              setCreatedWalletAddress(saved.address)
            }
            await load()
          }}
        />
      ) : null}

      {editing ? (
        <VaultItemDialog
          mode="edit"
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            await load()
          }}
        />
      ) : null}

      <Dialog
        open={createdWalletAddress !== null}
        onOpenChange={(open) => {
          if (!open) setCreatedWalletAddress(null)
        }}
      >
        <DialogContent className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--fg-ink)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Wallet saved</DialogTitle>
            <DialogDescription className="text-[var(--fg-muted)]">
              Fund this address with a small budget for your agents. The private
              key stays encrypted inside Kompyutah Vault.
            </DialogDescription>
          </DialogHeader>
          {createdWalletAddress ? (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 font-mono text-xs break-all">
              <span className="flex-1">{createdWalletAddress}</span>
              <button
                type="button"
                onClick={() => copyValue("new-wallet", createdWalletAddress)}
                className="btn-paper inline-flex h-8 shrink-0 items-center gap-1 px-2.5 text-xs"
              >
                {copiedKey === "new-wallet" ? (
                  <Check className="size-3.5" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                <span>{copiedKey === "new-wallet" ? "Copied" : "Copy"}</span>
              </button>
            </div>
          ) : null}
          <DialogFooter className="bg-[var(--bg-paper)]">
            <button
              type="button"
              onClick={() => setCreatedWalletAddress(null)}
              className="btn-aqua h-9 px-4 text-xs font-medium"
            >
              Done
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function VaultItemDialog(
  props:
    | {
        mode: "create"
        kind: VaultItemKind
        onClose: () => void
        onSaved: (item: PublicVaultItem) => Promise<void>
      }
    | {
        mode: "edit"
        item: PublicVaultItem
        onClose: () => void
        onSaved: (item: PublicVaultItem) => Promise<void>
      }
) {
  const kind = props.mode === "create" ? props.kind : props.item.kind
  const existing = props.mode === "edit" ? props.item : null

  const [label, setLabel] = useState(existing?.label ?? "")
  const [hints, setHints] = useState(existing?.hints ?? "")
  const [accessPolicy, setAccessPolicy] = useState<VaultAccessPolicy>(
    existing?.accessPolicy ?? (kind === "wallet" ? "approve" : "auto")
  )

  const [envName, setEnvName] = useState(
    existing?.kind === "env_secret" ? existing.envName : ""
  )
  const [secretValue, setSecretValue] = useState("")

  const [websites, setWebsites] = useState<string[]>(
    existing?.kind === "login" && existing.websites.length > 0
      ? existing.websites
      : [""]
  )
  const [username, setUsername] = useState(
    existing?.kind === "login" ? (existing.username ?? "") : ""
  )
  const [password, setPassword] = useState("")

  const [walletMode, setWalletMode] = useState<"generate" | "import">(
    "generate"
  )
  const [privateKey, setPrivateKey] = useState("")
  const [allowedChains, setAllowedChains] = useState<number[]>(
    existing?.kind === "wallet" ? existing.allowedChains : [4663]
  )
  const [customChain, setCustomChain] = useState("")
  const [maxTxEth, setMaxTxEth] = useState(
    existing?.kind === "wallet" ? weiToEthInput(existing.maxTxValueWei) : ""
  )
  const [dailyCapEth, setDailyCapEth] = useState(
    existing?.kind === "wallet"
      ? weiToEthInput(existing.dailySpendLimitWei)
      : ""
  )

  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function toggleChain(chainId: number) {
    setAllowedChains((prev) =>
      prev.includes(chainId)
        ? prev.filter((id) => id !== chainId)
        : [...prev, chainId]
    )
  }

  function addCustomChain() {
    const parsed = parseChainId(customChain)
    if (parsed === null) {
      setError("Chain ID must be a positive whole number.")
      return
    }
    setError(null)
    setAllowedChains((prev) =>
      prev.includes(parsed) ? prev : [...prev, parsed]
    )
    setCustomChain("")
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      let body: Record<string, unknown>
      if (props.mode === "create") {
        if (kind === "env_secret") {
          body = {
            kind,
            envName: envName.trim(),
            label: label.trim() || undefined,
            hints: hints.trim() || undefined,
            accessPolicy,
            value: secretValue,
          }
        } else if (kind === "login") {
          body = {
            kind,
            websites: websites.map((w) => w.trim()).filter(Boolean),
            username: username.trim() || undefined,
            label: label.trim() || undefined,
            hints: hints.trim() || undefined,
            accessPolicy,
            password,
          }
        } else {
          body = {
            kind,
            mode: walletMode,
            ...(walletMode === "import"
              ? { privateKey: privateKey.trim() }
              : {}),
            label: label.trim(),
            hints: hints.trim() || undefined,
            accessPolicy,
            allowedChains,
            maxTxValueWei: ethInputToWei(maxTxEth),
            dailySpendLimitWei: ethInputToWei(dailyCapEth),
          }
        }
      } else {
        body = {
          label: labelOrDefault(
            label,
            kind === "env_secret"
              ? envName
              : kind === "login"
                ? (websites.find((w) => w.trim()) ?? "")
                : ""
          ),
          hints: hints.trim() || null,
          accessPolicy,
        }
        if (kind === "env_secret") {
          body.envName = envName.trim()
          if (secretValue) body.value = secretValue
        } else if (kind === "login") {
          body.websites = websites.map((w) => w.trim()).filter(Boolean)
          body.username = username.trim() || null
          if (password) body.password = password
        } else {
          body.allowedChains = allowedChains
          body.maxTxValueWei = ethInputToWei(maxTxEth)
          body.dailySpendLimitWei = ethInputToWei(dailyCapEth)
        }
      }

      const url =
        props.mode === "create" ? "/api/vault" : `/api/vault/${props.item.id}`
      const method = props.mode === "create" ? "POST" : "PATCH"
      const res = await fetch(url, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      })
      const json = (await res.json()) as {
        item?: PublicVaultItem
        message?: string
      }
      if (!res.ok || !json.item) {
        setError(json.message || "Could not save Vault item.")
        return
      }
      await props.onSaved(json.item)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save Vault item."
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!existing) return
    setDeleting(true)
    setError(null)
    try {
      const result = await deleteVaultItem(existing.id)
      setConfirmingDelete(false)
      if (!result.ok) {
        setError(result.message)
        return
      }
      await props.onSaved(existing)
    } finally {
      setDeleting(false)
    }
  }

  const title =
    props.mode === "create"
      ? kind === "env_secret"
        ? "New environment secret"
        : kind === "login"
          ? "New login"
          : "New crypto wallet"
      : kind === "env_secret"
        ? "Edit environment secret"
        : kind === "login"
          ? "Edit login"
          : "Edit crypto wallet"

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--fg-ink)] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="text-[var(--fg-muted)]">
            Stored encrypted. Secret values can never be viewed after saving.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {kind === "env_secret" ? (
            <>
              <div className="space-y-1.5">
                <label className={labelClass} htmlFor="vault-env-name">
                  Environment variable name
                </label>
                <input
                  id="vault-env-name"
                  required
                  value={envName}
                  onChange={(e) => setEnvName(e.target.value)}
                  placeholder="OPENAI_API_KEY"
                  className={`${inputClass} font-mono`}
                />
                <p className={hintClass}>
                  Uppercase letters, numbers, and underscores.
                </p>
              </div>
              <div className="space-y-1.5">
                <label className={labelClass} htmlFor="vault-label">
                  Label (optional)
                </label>
                <input
                  id="vault-label"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="My API key"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <label className={labelClass} htmlFor="vault-secret">
                  {existing
                    ? "Replace secret value (optional)"
                    : "Secret value"}
                </label>
                <input
                  id="vault-secret"
                  type="password"
                  required={!existing}
                  value={secretValue}
                  onChange={(e) => setSecretValue(e.target.value)}
                  placeholder="••••••••••••"
                  className={inputClass}
                />
                <p className={hintClass}>
                  You cannot view this secret after you save it.
                </p>
              </div>
            </>
          ) : null}

          {kind === "login" ? (
            <>
              <div className="space-y-1.5">
                <label className={labelClass}>Website</label>
                <div className="space-y-2">
                  {websites.map((site, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <input
                        required={index === 0}
                        value={site}
                        onChange={(e) => {
                          const next = [...websites]
                          next[index] = e.target.value
                          setWebsites(next)
                        }}
                        placeholder="example.com"
                        className={inputClass}
                      />
                      {websites.length > 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setWebsites(websites.filter((_, i) => i !== index))
                          }
                          className="btn-paper inline-flex h-10 shrink-0 items-center px-2.5 text-xs text-[var(--accent-crimson)]"
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setWebsites([...websites, ""])}
                  className="btn-paper mt-1 inline-flex h-8 items-center gap-1 px-2.5 text-xs"
                >
                  <Plus className="size-3.5" aria-hidden />
                  <span>Add website</span>
                </button>
              </div>
              <div className="space-y-1.5">
                <label className={labelClass} htmlFor="vault-username">
                  Username or email (optional)
                </label>
                <input
                  id="vault-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="name@example.com"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <label className={labelClass} htmlFor="vault-password">
                  {existing ? "Replace password (optional)" : "Password"}
                </label>
                <input
                  id="vault-password"
                  type="password"
                  required={!existing}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className={inputClass}
                />
                <p className={hintClass}>
                  You cannot view this password after you save it.
                </p>
              </div>
              <div className="space-y-1.5">
                <label className={labelClass} htmlFor="vault-login-label">
                  Label (optional)
                </label>
                <input
                  id="vault-login-label"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Work dashboard"
                  className={inputClass}
                />
              </div>
            </>
          ) : null}

          {kind === "wallet" ? (
            <>
              {!existing ? (
                <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-1">
                  {(
                    [
                      ["generate", "Generate agent wallet"],
                      ["import", "Import private key"],
                    ] as const
                  ).map(([id, text]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setWalletMode(id)}
                      className={`h-8 rounded-md text-xs font-medium transition-colors ${
                        walletMode === id
                          ? "bg-[var(--bg-surface)] text-[var(--fg-ink)] shadow-xs"
                          : "text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
                      }`}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              ) : existing.kind === "wallet" ? (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 font-mono text-xs break-all text-[var(--fg-muted)]">
                  {existing.address}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label className={labelClass} htmlFor="vault-wallet-label">
                  Label
                </label>
                <input
                  id="vault-wallet-label"
                  required
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Agent burner wallet"
                  className={inputClass}
                />
              </div>

              {!existing && walletMode === "import" ? (
                <div className="space-y-1.5">
                  <label className={labelClass} htmlFor="vault-pk">
                    Private key
                  </label>
                  <input
                    id="vault-pk"
                    type="password"
                    required
                    value={privateKey}
                    onChange={(e) => setPrivateKey(e.target.value)}
                    placeholder="0x…"
                    className={`${inputClass} font-mono`}
                  />
                  <p className={hintClass}>
                    Encrypted inside Vault and never exposed to agents.
                  </p>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label className={labelClass}>Allowed chains</label>
                <div className="flex flex-wrap gap-1.5">
                  {CHAIN_PRESETS.map((preset) => {
                    const active = allowedChains.includes(preset.id)
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => toggleChain(preset.id)}
                        className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                          active
                            ? "border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)]/15 text-[var(--fg-ink)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-paper)] text-[var(--fg-muted)]"
                        }`}
                      >
                        {preset.label}
                      </button>
                    )
                  })}
                  {allowedChains
                    .filter((id) => !CHAIN_PRESETS.some((p) => p.id === id))
                    .map((id) => (
                      <button
                        key={id}
                        type="button"
                        aria-label={`Remove chain ${id}`}
                        onClick={() => toggleChain(id)}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)]/15 px-2.5 py-1 font-mono text-[11px] text-[var(--fg-ink)]"
                      >
                        Chain {id}
                        <X className="size-3" aria-hidden />
                      </button>
                    ))}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    value={customChain}
                    onChange={(e) => setCustomChain(e.target.value)}
                    placeholder="Custom chain ID"
                    className={`${inputClass} h-9 font-mono text-xs`}
                  />
                  <button
                    type="button"
                    onClick={addCustomChain}
                    className="btn-paper h-9 shrink-0 px-3 text-xs"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className={labelClass} htmlFor="vault-max-tx">
                    Max per tx (ETH)
                  </label>
                  <input
                    id="vault-max-tx"
                    value={maxTxEth}
                    onChange={(e) => setMaxTxEth(e.target.value)}
                    placeholder="0.05"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={labelClass} htmlFor="vault-daily-cap">
                    Daily limit (ETH)
                  </label>
                  <input
                    id="vault-daily-cap"
                    value={dailyCapEth}
                    onChange={(e) => setDailyCapEth(e.target.value)}
                    placeholder="0.2"
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>
            </>
          ) : null}

          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="vault-hints">
              Hints (optional)
            </label>
            <input
              id="vault-hints"
              value={hints}
              onChange={(e) => setHints(e.target.value)}
              placeholder="Tell agents when to use this entry"
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className={labelClass}>Approval policy</label>
            <Select
              value={accessPolicy}
              onValueChange={(value) => {
                if (value === "auto" || value === "approve") {
                  setAccessPolicy(value)
                }
              }}
            >
              <SelectTrigger className="h-10 w-full border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--fg-ink)]">
                <SelectValue>
                  {accessPolicy === "auto"
                    ? "Auto (agent can use directly)"
                    : "Ask before use (approve on /desktop)"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">
                  Auto (agent can use directly)
                </SelectItem>
                <SelectItem value="approve">
                  Ask before use (approve on /desktop)
                </SelectItem>
              </SelectContent>
            </Select>
            {kind === "wallet" && accessPolicy === "auto" ? (
              <p className={hintClass}>
                Auto covers plain transfers within the limits. Contract calls,
                token transfers, and signatures always ask.
              </p>
            ) : null}
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 text-xs text-[var(--fg-muted)]">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              {kind === "env_secret"
                ? "Connected agents can inject this secret into shell commands without seeing its value."
                : kind === "login"
                  ? "Connected agents can sign in blindly on matching HTTPS websites over CDP stdin."
                  : "Private keys stay inside Kompyutah Vault and never enter your desktop or agent context."}
            </span>
          </div>

          {error ? (
            <p className="text-xs text-[var(--accent-crimson)]">{error}</p>
          ) : null}

          <DialogFooter className="items-center justify-between gap-2 bg-[var(--bg-paper)] sm:justify-between">
            <div>
              {existing ? (
                <button
                  type="button"
                  disabled={deleting || saving}
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex h-9 items-center gap-1.5 text-xs font-medium text-[var(--accent-crimson)] hover:underline disabled:opacity-50"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  <span>{deleting ? "Deleting…" : "Delete"}</span>
                </button>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={props.onClose}
                className="btn-paper h-9 px-3 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || deleting}
                className="btn-aqua h-9 px-4 text-xs font-medium disabled:opacity-50"
              >
                {saving
                  ? "Saving…"
                  : existing
                    ? "Save changes"
                    : kind === "env_secret"
                      ? "Save secret"
                      : kind === "login"
                        ? "Save login"
                        : "Save wallet"}
              </button>
            </div>
          </DialogFooter>
        </form>

        {existing && confirmingDelete ? (
          <DeleteItemDialog
            item={existing}
            deleting={deleting}
            onCancel={() => setConfirmingDelete(false)}
            onConfirm={() => void handleDelete()}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function DeleteItemDialog({
  item,
  deleting,
  onCancel,
  onConfirm,
}: {
  item: PublicVaultItem
  deleting: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const [typed, setTyped] = useState("")
  const { title, warning, subject, typedLabel } = deleteConfirmation(item)

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !deleting) onCancel()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="[overflow-wrap:anywhere]">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription>{warning}</AlertDialogDescription>
        </AlertDialogHeader>
        <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-2 font-mono text-xs break-all">
          {subject}
        </p>
        {typedLabel !== null ? (
          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="vault-delete-confirm">
              Type <span className="font-mono">{typedLabel}</span> to confirm
            </label>
            <input
              id="vault-delete-confirm"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              className={inputClass}
            />
          </div>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={deleting || !isDeleteConfirmed(item, typed)}
            onClick={onConfirm}
          >
            {deleting ? "Deleting…" : "Delete"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
