import { createAuthPlugin } from "@better-auth-ui/core"
import { KeyRound } from "lucide-react"
import dynamic from "next/dynamic"
import { Fragment, createElement } from "react"

declare module "@better-auth-ui/core" {
  interface SettingsViewPaths {
    vault: string
  }
}

const VaultSettings = dynamic(() =>
  import("@/components/vault/vault-settings").then((mod) => mod.VaultSettings)
)

const label = createElement(
  Fragment,
  null,
  createElement(KeyRound, { className: "text-muted-foreground" }),
  "Vault"
)

export const vaultPlugin = createAuthPlugin("vault", () => ({
  viewPaths: { settings: { vault: "vault" } },
  settingsTabs: [
    {
      view: "vault" as const,
      label,
      component: VaultSettings,
    },
  ],
}))
