import { PaymentServiceError } from "@kompyutah/billing/service"

import { PORTAL_OPEN_FAILED } from "./api-error"

/** Map a payment-service portal failure to the billing API response. */
export function portalFailureResponse(error: unknown): {
  status: 404 | 502 | 503
  body: { code: string; message: string }
  logStatus: string
} {
  const status = error instanceof PaymentServiceError ? error.status : null
  const code = error instanceof PaymentServiceError ? error.code : null
  if (status === 404 || code === "NO_CUSTOMER") {
    return {
      status: 404,
      body: {
        code: "NO_CUSTOMER",
        message: "No card billing is on this account yet.",
      },
      logStatus: status !== null ? String(status) : "unreachable",
    }
  }
  if (status === 503 || code === "RAIL_DISABLED") {
    return {
      status: 503,
      body: {
        code: "RAIL_DISABLED",
        message: "This payment option is unavailable right now.",
      },
      logStatus: status !== null ? String(status) : "unreachable",
    }
  }
  return {
    status: 502,
    body: {
      code: "PAYMENT_SERVICE_ERROR",
      message: PORTAL_OPEN_FAILED,
    },
    logStatus: status !== null ? String(status) : "unreachable",
  }
}
