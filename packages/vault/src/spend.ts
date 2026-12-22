import { createHash } from "node:crypto"

import type { VaultAccessPolicy } from "./types"

/**
 * One row of `vault_spend_log`. `reserved` holds budget while the vault signs,
 * and `broadcasting` is written before the RPC sees the transaction, so a
 * `reserved` row has never left the vault.
 */
export type SpendStatus =
  | "reserved"
  | "broadcasting"
  | "sent"
  | "signed"
  | "failed"

export type SettledSpendStatus = Exclude<SpendStatus, "reserved">

export const SPEND_PREDECESSOR: Record<SettledSpendStatus, SpendStatus> = {
  broadcasting: "reserved",
  signed: "reserved",
  failed: "reserved",
  sent: "broadcasting",
}

export const UNCOUNTED_SPEND_STATUS: SpendStatus = "failed"

export const STALE_RESERVATION_MS = 5 * 60_000

export type WalletSend = {
  itemId: string
  chainId: number
  to: string
  valueWei?: string
  data?: string
  broadcast?: boolean
}

function normalizeCalldata(data: string | undefined): string {
  return data?.trim().toLowerCase() || "0x"
}

/** Same hash for two spellings of the same send. */
export function walletSendHash(send: WalletSend): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        send.itemId,
        send.chainId,
        send.to.trim().toLowerCase(),
        send.valueWei?.trim().replace(/^0+(?=\d)/, "") || "0",
        normalizeCalldata(send.data),
        send.broadcast !== false,
      ])
    )
    .digest("hex")
}

export type WalletSignRequest =
  | { kind: "message" }
  | { kind: "typed_data" }
  | { kind: "transaction"; data?: string }

/** The caps count native value, so only a plain native transfer is measurable. */
export function walletNeedsApproval(
  accessPolicy: VaultAccessPolicy,
  request: WalletSignRequest
): boolean {
  if (accessPolicy === "approve") return true
  return (
    request.kind !== "transaction" || normalizeCalldata(request.data) !== "0x"
  )
}
