"use client"

import { HydrationBoundary, type DehydratedState } from "@tanstack/react-query"
import { ArrowLeft } from "lucide-react"
import Link from "next/link"

import { Auth } from "@/components/auth/auth"
import { Organization } from "@/components/auth/organization/organization"
import { OrganizationSwitcher } from "@/components/auth/organization/organization-switcher"
import { Settings } from "@/components/auth/settings/settings"

function WorkspaceNavHeader({ section }: { section: string }) {
  return (
    <header className="sticky top-0 z-30 h-12 border-b border-black/10 bg-[#FAF9F5]/90 backdrop-blur-md dark:border-white/10 dark:bg-[#12151B]/90">
      <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-3 px-4 text-xs sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="font-semibold tracking-tight transition-opacity hover:opacity-75"
          >
            kompyutah
          </Link>
          <span className="text-black/20 dark:text-white/20">/</span>
          <span className="font-mono text-[11px] text-[#5C6776] dark:text-[#98A2B3]">
            {section}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <OrganizationSwitcher />
          <Link
            href="/desktop"
            className="inline-flex items-center gap-1.5 rounded-full border border-black/12 bg-white px-3 py-1 font-mono text-[11px] font-medium transition-colors hover:bg-black/5 dark:border-white/12 dark:bg-[#1A1F28] dark:hover:bg-white/5"
          >
            <ArrowLeft className="size-3" aria-hidden />
            <span>desktop</span>
          </Link>
        </div>
      </div>
    </header>
  )
}

export function AuthScreen({ path }: { path: string }) {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Auth path={path} />
    </main>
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
    <HydrationBoundary state={state}>
      <div className="min-h-svh bg-[#FAF9F5] text-[#161B22] dark:bg-[#12151B] dark:text-[#F2F1EC]">
        <WorkspaceNavHeader section="settings" />
        <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
          <Settings path={path} />
        </main>
      </div>
    </HydrationBoundary>
  )
}

export function OrganizationScreen({
  path,
  state,
}: {
  path: string
  state: DehydratedState
}) {
  return (
    <HydrationBoundary state={state}>
      <div className="min-h-svh bg-[#FAF9F5] text-[#161B22] dark:bg-[#12151B] dark:text-[#F2F1EC]">
        <WorkspaceNavHeader section="organization" />
        <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
          <Organization path={path} />
        </main>
      </div>
    </HydrationBoundary>
  )
}
