import { redirect } from "next/navigation"

import { getServerSession } from "@/lib/desktop.server"

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getServerSession()
  if (!session) {
    redirect("/auth/sign-in?redirectTo=%2Fdesktop")
  }

  return <>{children}</>
}
