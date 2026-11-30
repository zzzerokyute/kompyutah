import { cimd } from "@better-auth/cimd"
import { fetchClientMetadataResource } from "@better-auth/cimd/node"
import { mcp } from "@better-auth/mcp"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { jwt } from "better-auth/plugins"

import { authBasePath } from "@/lib/auth-path"

import * as schema from "./db/schema"

export function createAuth(
  database: Parameters<typeof drizzleAdapter>[0],
  trustedOrigins: string[],
  mcpResourceUrl = "http://localhost:3000/api/mcp"
) {
  return betterAuth({
    basePath: authBasePath,
    trustedOrigins,
    emailAndPassword: {
      enabled: true,
    },
    socialProviders: {
      twitter: {
        clientId: process.env.TWITTER_CLIENT_ID ?? "",
        clientSecret: process.env.TWITTER_CLIENT_SECRET ?? "",
      },
    },
    plugins: [
      jwt(),
      mcp({
        loginPage: "/auth/sign-in",
        consentPage: "/auth/oauth-consent",
        resource: mcpResourceUrl,
        scopes: [
          "openid",
          "profile",
          "email",
          "offline_access",
          "desktop:read",
          "desktop:write",
        ],
      }),
      cimd({
        fetchClientMetadataResource,
        metadataProfile: "mcp-2026-07-28",
      }),
    ],
    database: drizzleAdapter(database, {
      provider: "pg",
      schema,
    }),
  })
}
