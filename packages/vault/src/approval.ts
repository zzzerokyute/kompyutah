export type VaultApprovalStatus =
  | "pending"
  | "resolved"
  | "declined"
  | "expired"

export type VaultApprovalRow = {
  id: string
  userId: string
  kind: string
  status: VaultApprovalStatus
  tabKey: string
  approval: unknown
  updatedAt: Date
}

export const VAULT_APPROVAL_TTL_MS = 10 * 60 * 1000

/**
 * The whole rule for spending one granted approval: every `match` column is
 * equal, the shown payload is not null, and the grant is not older than
 * `grantedSince`. Then `set` applies, which breaks the match for the next caller.
 */
export function vaultApprovalConsume(claim: {
  requestId: string
  userId: string
  digest: string
  now: Date
}) {
  return {
    match: {
      id: claim.requestId,
      userId: claim.userId,
      kind: "vault_approval",
      status: "resolved",
      tabKey: claim.digest,
    } as const,
    grantedSince: new Date(claim.now.getTime() - VAULT_APPROVAL_TTL_MS),
    set: { status: "expired" } as const,
  }
}

export function canConsumeVaultApproval(
  row: VaultApprovalRow,
  rule: ReturnType<typeof vaultApprovalConsume>
): boolean {
  return (
    Object.entries(rule.match).every(
      ([column, value]) => row[column as keyof typeof rule.match] === value
    ) &&
    row.approval !== null &&
    row.updatedAt >= rule.grantedSince
  )
}
