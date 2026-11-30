"use client"

import { HydrationBoundary, type DehydratedState } from "@tanstack/react-query"

import { Auth } from "@/components/auth/auth"
import { Settings } from "@/components/auth/settings/settings"
import { Providers } from "@/components/providers"

export function AuthScreen({ path }: { path: string }) {
  return (
    <Providers>
      <main className="flex min-h-svh items-center justify-center p-6">
        <Auth path={path} />
      </main>
    </Providers>
  )
}

export function SettingsScreen({
  path,
  state,
}: {
  path: string
  state: DehydratedState
}) {
  return (
    <Providers>
      <HydrationBoundary state={state}>
        <main className="flex min-h-svh items-center justify-center p-6">
          <Settings path={path} />
        </main>
      </HydrationBoundary>
    </Providers>
  )
}
