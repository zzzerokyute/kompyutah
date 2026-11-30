import { redirect } from "next/navigation"

import { DesktopConsole } from "@/components/desktop/desktop-console"
import { getInitialDesktop, getServerSession } from "@/lib/desktop.server"

export default async function DesktopPage() {
  const session = await getServerSession()
  if (!session) {
    redirect("/auth/sign-in?redirectTo=%2Fdesktop")
  }

  const { data, loadError } = await getInitialDesktop(session.user.id)

  return (
    <DesktopConsole
      initialData={data}
      initialError={loadError}
      user={{
        name: session.user.name,
        email: session.user.email,
      }}
    />
  )
}
