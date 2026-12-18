import { createAuthPlugin } from "@better-auth-ui/core"
// Registers "billing" as a settings view path (type-only module augmentation).
import type {} from "@better-auth-ui/core/plugins/billing"
import { CreditCard } from "lucide-react"
import { createElement } from "react"

import {
  OrganizationBillingSettings,
  UserBillingSettings,
} from "@/components/auth/billing/billing-settings"
import { SETTINGS_BILLING_ENABLED } from "@/lib/settings-billing"

const label = createElement(
  "span",
  { className: "flex items-center gap-1" },
  createElement(CreditCard, { className: "text-muted-foreground" }),
  "Billing"
)

export const billingPlugin = createAuthPlugin("billing", () => ({
  viewPaths: { settings: { billing: "billing" } },
  settingsTabs: SETTINGS_BILLING_ENABLED
    ? [{ view: "billing" as const, label, component: UserBillingSettings }]
    : [],
  organizationTabs: [
    {
      id: "billing",
      path: "billing",
      label,
      component: OrganizationBillingSettings,
    },
  ],
}))
