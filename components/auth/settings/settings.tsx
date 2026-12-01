"use client"

import type { SettingsView } from "@better-auth-ui/core"
import { useAuth, useAuthenticate } from "@better-auth-ui/react"
import { useMemo } from "react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "cn"
import { AccountSettings } from "./account/account-settings"
import { SecuritySettings } from "./security/security-settings"

const settingsMenu =
  "flex h-auto w-full flex-wrap items-end justify-start gap-x-4 gap-y-1 rounded-none border-b border-[var(--border-subtle)] bg-transparent p-0"
const settingsItem =
  "h-8 w-auto flex-none cursor-pointer rounded-none border-0 bg-transparent px-0 text-xs font-normal lowercase text-[var(--fg-muted)] shadow-none hover:bg-transparent hover:text-[var(--fg-ink)] data-active:bg-transparent data-active:text-[var(--fg-ink)] data-active:shadow-none dark:bg-transparent dark:text-[var(--fg-muted)] dark:hover:bg-transparent dark:hover:text-[var(--fg-ink)] dark:data-active:border-transparent dark:data-active:bg-transparent dark:data-active:text-[var(--fg-ink)] focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)] [&_svg]:hidden after:bg-[var(--accent-cobalt)]"

export type SettingsProps = {
  className?: string
  path?: string
  /** @remarks `SettingsView` */
  view?: SettingsView
  hideNav?: boolean
}

/**
 * Renders the settings UI and activates the appropriate settings view based on `view` or `path`.
 *
 * @param className - Additional CSS class names applied to the root container
 * @param path - Route path used to resolve which settings view to activate when `view` is not provided
 * @param view - Explicit settings view to activate (for example, `"account"` or `"security"`)
 * @param hideNav - When `true`, hides the settings navigation tabs
 * @returns A JSX element rendering the settings layout and the selected settings panel
 */
export function Settings({ className, view, path, hideNav }: SettingsProps) {
  const { authClient, basePaths, localization, viewPaths, plugins, navigate } =
    useAuth()
  useAuthenticate(authClient)

  if (!view && !path) {
    throw new Error("[Better Auth UI] Either `view` or `path` must be provided")
  }

  const currentView = useMemo(() => {
    if (view) return view
    if (!path) return undefined

    const match = [
      viewPaths.settings,
      ...plugins.map((plugin) => plugin.viewPaths?.settings)
    ]
      .flatMap((source) => Object.entries(source ?? {}))
      .find(([, segment]) => segment === path)

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the keys come from SettingsViewPaths objects; Object.entries widens them to string
    return match?.[0] as SettingsView | undefined
  }, [view, path, viewPaths.settings, plugins])

  if (!currentView) {
    const validPaths = [
      viewPaths.settings,
      ...plugins.map((plugin) => plugin.viewPaths?.settings)
    ]
      .flatMap((source) => Object.values({ ...source }))
      .join(", ")
    throw new Error(
      `[Better Auth UI] Unknown settings path "${path}". Valid paths are: ${validPaths}`
    )
  }

  return (
    <Tabs
      value={currentView}
      data-settings
      className={cn("w-full gap-5", className)}
    >
      <div className={cn(hideNav && "hidden")}>
        <TabsList
          variant="line"
          aria-label={localization.settings.settings}
          className={settingsMenu}
        >
          <TabsTrigger
            value="account"
            className={settingsItem}
            onClick={() => {
              navigate({
                to: `${basePaths.settings}/${viewPaths.settings.account}`
              })
            }}
          >
            {localization.settings.account}
          </TabsTrigger>

          <TabsTrigger
            value="security"
            className={settingsItem}
            onClick={() => {
              navigate({
                to: `${basePaths.settings}/${viewPaths.settings.security}`
              })
            }}
          >
            {localization.settings.security}
          </TabsTrigger>

          {plugins.flatMap(
            (plugin) =>
              plugin.settingsTabs?.map((settingsTab) => (
                <TabsTrigger
                  key={`${plugin.id}-${settingsTab.view}`}
                  value={settingsTab.view}
                  className={settingsItem}
                  onClick={() => {
                    navigate({
                      to: `${basePaths.settings}/${plugin.viewPaths?.settings?.[settingsTab.view]}`
                    })
                  }}
                >
                  {settingsTab.label}
                </TabsTrigger>
              )) ?? []
          )}
        </TabsList>
      </div>

      <TabsContent value="account" tabIndex={-1}>
        <AccountSettings />
      </TabsContent>

      <TabsContent value="security" tabIndex={-1}>
        <SecuritySettings />
      </TabsContent>

      {plugins.flatMap((plugin) =>
        plugin.settingsTabs?.map((settingsTab) => (
          <TabsContent
            key={`${plugin.id}-${settingsTab.view}`}
            value={settingsTab.view}
            tabIndex={-1}
          >
            <settingsTab.component />
          </TabsContent>
        ))
      )}
    </Tabs>
  )
}
