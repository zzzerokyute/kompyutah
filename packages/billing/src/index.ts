import { parseServerEnv } from "@kompyutah/secrets"

import { createPaymentClient, type Grant, type PaymentClient } from "./service"

export * from "./service"

let client: PaymentClient | null | undefined
let billingFailureHandler: ((detail: string) => void) | undefined

export function onBillingFailure(handler: (detail: string) => void): void {
  billingFailureHandler = handler
}

function noteBillingFailure(detail: string): void {
  billingFailureHandler?.(detail)
}

export function reportBillingFailure(detail: string): void {
  noteBillingFailure(detail)
}

/** The payment service client, or null when billing is not configured. */
export function paymentService(): PaymentClient | null {
  if (client !== undefined) return client
  const env = parseServerEnv(process.env)
  const url = env.PAYMENT_SERVICE_URL.trim()
  const token = env.PAYMENT_SERVICE_TOKEN.trim()
  client =
    url && token
      ? createPaymentClient({
          url,
          token,
          warn: (message) => {
            console.warn(message)
            noteBillingFailure(message)
          },
        })
      : null
  return client
}

/** Live grants for these references. Billing not configured means none. */
export function liveGrants(
  referenceIds: readonly string[],
  opts: { fresh?: boolean } = {}
): Promise<Grant[]> {
  return (
    paymentService()?.entitlements(referenceIds, opts) ?? Promise.resolve([])
  )
}
