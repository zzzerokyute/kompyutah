"use client"

import { QueryClientProvider } from "@tanstack/react-query"
import { useTheme } from "next-themes"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ReactNode } from "react"

import { AuthProvider } from "@/components/auth/auth-provider"
import { PostHogUser } from "@/components/posthog-user"
import { billingPlugin } from "@/lib/auth/billing-plugin"
import { oauthProviderPlugin } from "@/lib/auth/oauth-provider-plugin"
import { organizationPlugin } from "@/lib/auth/organization-plugin"
import { themePlugin } from "@/lib/auth/theme-plugin"
import { authClient } from "@/lib/auth-client"
import { kompyutahBillingAdapter } from "@/lib/billing-adapter"
import { getQueryClient } from "@/lib/query-client"

export function Providers({ children }: { children: ReactNode }) {
  const queryClient = getQueryClient()
  const router = useRouter()

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider
        authClient={authClient}
        queryClient={queryClient}
        plugins={[
          themePlugin({ useTheme }),
          oauthProviderPlugin(),
          organizationPlugin({ teams: true }),
          billingPlugin({
            adapter: kompyutahBillingAdapter,
            user: true,
            organization: true,
          }),
        ]}
        socialProviders={["twitter"]}
        redirectTo="/desktop"
        emailAndPassword={{
          enabled: true,
          forgotPassword: false,
          requireEmailVerification: false,
        }}
        navigate={({ to, replace }) =>
          replace ? router.replace(to) : router.push(to)
        }
        Link={Link}
      >
        <PostHogUser />
        {children}
      </AuthProvider>
    </QueryClientProvider>
  )
}
