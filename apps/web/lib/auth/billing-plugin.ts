import { createAuthPlugin } from "@better-auth-ui/core"
// Registers "billing" as a settings view path (type-only module augmentation).
import type {} from "@better-auth-ui/core/plugins/billing"
import { CreditCard } from "lucide-react"
import dynamic from "next/dynamic"
import { Fragment, createElement } from "react"

import { SETTINGS_BILLING_ENABLED } from "@/lib/settings-billing"

const UserBillingSettings = dynamic(() =>
  import("@/components/auth/billing/billing-settings").then(
    (mod) => mod.UserBillingSettings
  )
)

const OrganizationBillingSettings = dynamic(() =>
  import("@/components/auth/billing/billing-settings").then(
    (mod) => mod.OrganizationBillingSettings
  )
)

const label = createElement(
  Fragment,
  null,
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
