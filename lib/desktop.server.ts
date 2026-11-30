import "server-only"

import { headers } from "next/headers"

import { auth } from "@/server/auth"
import type { DesktopResponse } from "@/server/routes/desktop/model"
import { getDesktopForUser } from "@/server/routes/desktop/service"

export async function getServerSession() {
  return auth.api.getSession({
    headers: await headers(),
  })
}

export async function getInitialDesktop(
  userId: string
): Promise<{ data: DesktopResponse; loadError: string | null }> {
  try {
    const data = await getDesktopForUser(userId)
    return { data, loadError: null }
  } catch (error) {
    return {
      data: {
        desktop: null,
        auditLogs: [],
        runtimeConfigured: false,
        mcpUrl: "/api/mcp",
      },
      loadError:
        error instanceof Error
          ? error.message
          : "Failed to load desktop state. Run database migrations if needed.",
    }
  }
}
