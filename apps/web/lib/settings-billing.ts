/** User settings billing. With no payment service the page says billing is not set up. */
export const SETTINGS_BILLING_ENABLED = true

export const settingsBillingPath = SETTINGS_BILLING_ENABLED
  ? "/settings/billing"
  : "/settings/account"
