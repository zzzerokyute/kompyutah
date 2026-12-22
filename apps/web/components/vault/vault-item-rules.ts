type DeletableItem =
  | { kind: "env_secret"; label: string; envName: string }
  | { kind: "login"; label: string; websites: string[] }
  | { kind: "wallet"; label: string; address: string }

/**
 * Vault does not record whether a wallet key was generated or imported, so
 * every wallet is treated as the only copy and needs its label typed.
 */
export function deleteConfirmation(item: DeletableItem): {
  title: string
  warning: string
  subject: string
  typedLabel: string | null
} {
  if (item.kind === "wallet") {
    return {
      title: `Delete wallet "${item.label}"?`,
      warning:
        "This destroys the private key. It cannot be recovered, and any funds left at this address are lost unless you have your own copy of the key.",
      subject: item.address,
      typedLabel: item.label,
    }
  }
  if (item.kind === "login") {
    return {
      title: `Delete login "${item.label}"?`,
      warning: "The saved password is removed. Agents can no longer use it.",
      subject: item.websites.join(", "),
      typedLabel: null,
    }
  }
  return {
    title: `Delete secret "${item.label}"?`,
    warning: "The saved value is removed. Agents can no longer use it.",
    subject: item.envName,
    typedLabel: null,
  }
}

export function isDeleteConfirmed(item: DeletableItem, typed: string): boolean {
  const { typedLabel } = deleteConfirmation(item)
  return typedLabel === null || typed.trim() === typedLabel.trim()
}

/** An emptied optional label falls back to the same default as a new item. */
export function labelOrDefault(label: string, fallback: string): string {
  return label.trim() || fallback.trim().slice(0, 120)
}

export function parseChainId(value: string): number | null {
  const trimmed = value.trim()
  if (!/^[1-9]\d*$/.test(trimmed)) return null
  const chainId = Number(trimmed)
  return Number.isSafeInteger(chainId) ? chainId : null
}

export async function deleteVaultItem(
  id: string,
  fetcher: typeof fetch = fetch
): Promise<{ ok: true } | { ok: false; message: string }> {
  let res: Response
  try {
    res = await fetcher(`/api/vault/${encodeURIComponent(id)}`, {
      method: "DELETE",
    })
  } catch {
    return {
      ok: false,
      message:
        "Could not reach the Vault service. The item may not have been deleted.",
    }
  }
  if (res.ok) return { ok: true }
  const body = (await res.json().catch(() => null)) as {
    message?: string
  } | null
  return { ok: false, message: body?.message || "Could not delete item." }
}
