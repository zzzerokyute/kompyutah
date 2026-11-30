import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { authBasePath } from "@/lib/auth-path"
import * as schema from "./db/schema"

export function createAuth(
  database: Parameters<typeof drizzleAdapter>[0],
  trustedOrigins: string[]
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
    database: drizzleAdapter(database, {
      provider: "pg",
      schema,
    }),
  })
}
