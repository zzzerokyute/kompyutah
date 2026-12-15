import { oauthProviderClient } from "@better-auth/oauth-provider/client"
import { stripeClient } from "@better-auth/stripe/client"
import {
  emailOTPClient,
  magicLinkClient,
  organizationClient,
} from "better-auth/client/plugins"
import { createAuthClient } from "better-auth/react"

import { authBasePath } from "@/lib/auth-path"

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_APP_URL,
  basePath: authBasePath,
  plugins: [
    emailOTPClient(),
    magicLinkClient(),
    oauthProviderClient(),
    organizationClient({
      teams: {
        enabled: true,
      },
    }),
    stripeClient({
      subscription: true,
    }),
  ],
})
