import { viewPaths } from "@better-auth-ui/core"
import { ensureSessionServer } from "@better-auth-ui/core/server"
import { dehydrate } from "@tanstack/react-query"
import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"

import { SettingsScreen } from "@/components/auth-screen"
import { getQueryClient } from "@/lib/query-client"
import { auth } from "@/server/auth"

const settingsPaths = new Set<string>([
  ...Object.values(viewPaths.settings),
  "organizations",
  "billing",
])

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ path: string }>
}) {
  const { path } = await params

  if (!settingsPaths.has(path)) {
    notFound()
  }

  const queryClient = getQueryClient()
  const session = await ensureSessionServer(queryClient, auth, {
    headers: await headers(),
  })

  if (!session) {
    const redirectTo = encodeURIComponent(`/settings/${path}`)
    redirect(`/auth/sign-in?redirectTo=${redirectTo}`)
  }

  return <SettingsScreen path={path} state={dehydrate(queryClient)} />
}
