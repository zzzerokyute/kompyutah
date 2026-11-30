import { oauthProviderClient } from "@better-auth/oauth-provider/client"
import { createAuthClient } from "better-auth/react"

import { authBasePath } from "@/lib/auth-path"

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_APP_URL,
  basePath: authBasePath,
  plugins: [oauthProviderClient()],
})
