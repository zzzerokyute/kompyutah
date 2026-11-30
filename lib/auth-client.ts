import { createAuthClient } from "better-auth/react"
import { env } from "@/env"
import { authBasePath } from "@/lib/auth-path"

export const authClient = createAuthClient({
  baseURL: env.NEXT_PUBLIC_APP_URL,
  basePath: authBasePath,
})
