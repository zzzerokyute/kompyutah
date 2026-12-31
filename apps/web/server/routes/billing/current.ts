import type { Grant } from "@kompyutah/billing"

export type BillingCurrent = {
  plan: Grant["plan"]
  rail: Grant["rail"]
  seats: number | null
  endsAt: string
  cancelAtNextBillingDate?: true
  cancelEndsAt?: string
}

/** The summary `current` object, including pending card-cancel fields when set. */
export function billingCurrent(grant: Grant): BillingCurrent {
  return {
    plan: grant.plan,
    rail: grant.rail,
    seats: grant.seats,
    endsAt: grant.endsAt,
    ...(grant.cancelAtNextBillingDate
      ? {
          cancelAtNextBillingDate: true as const,
          ...(grant.cancelEndsAt ? { cancelEndsAt: grant.cancelEndsAt } : {}),
        }
      : {}),
  }
}
