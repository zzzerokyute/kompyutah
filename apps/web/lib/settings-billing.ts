/** User settings billing. Off until the billing feature ships. */
export const SETTINGS_BILLING_ENABLED = false

export const settingsBillingPath = SETTINGS_BILLING_ENABLED
  ? "/settings/billing"
  : "/settings/account"
