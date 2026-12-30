import {
  liveGrants,
  paymentService,
  PaymentServiceError,
  reportBillingFailure,
} from "@kompyutah/billing"

export const DELETION_CANCEL_WAIT =
  "Account deletion is waiting because the card subscription could not be cancelled. Try again in a minute."

/**
 * Cancel every open card subscription before the account is deleted.
 * A missing payment service is fine. A failed cancel must stop deletion.
 */
export async function cancelCardForDeletion(userId: string): Promise<void> {
  const service = paymentService()
  if (!service) return
  try {
    await service.cancelCard(userId)
  } catch (error) {
    if (
      error instanceof PaymentServiceError &&
      (error.status === 503 || error.code === "RAIL_DISABLED")
    ) {
      const grants = await liveGrants([userId], { fresh: true })
      if (!grants.some((grant) => grant.rail === "dodo")) return
    }
    const detail =
      error instanceof Error
        ? error.message
        : "card cancel failed before account deletion"
    reportBillingFailure(`deletion cancel failed for ${userId}: ${detail}`)
    throw new Error(DELETION_CANCEL_WAIT)
  }
}
