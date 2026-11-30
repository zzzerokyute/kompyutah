import { viewPaths } from "@better-auth-ui/core"
import { notFound } from "next/navigation"

import { AuthScreen } from "@/components/auth-screen"

const authPaths = new Set<string>(Object.values(viewPaths.auth))

export default async function AuthPage({
  params,
}: {
  params: Promise<{ path: string }>
}) {
  const { path } = await params

  if (!authPaths.has(path)) {
    notFound()
  }

  return <AuthScreen path={path} />
}
