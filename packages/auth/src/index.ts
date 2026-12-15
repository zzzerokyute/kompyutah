import { createDb, pool } from "@kompyutah/db"
import * as schema from "@kompyutah/db/schema"
import { parseServerEnv } from "@kompyutah/secrets"

import { createAuth } from "./config"
import { logMailMode } from "./mail/policy"
import { mcpEndpoint } from "./paths"

logMailMode(process.env)

const database = createDb(pool, schema)

export { authBasePath, mcpEndpoint, MCP_PATH } from "./paths"
export { createAuth } from "./config"

function origin(value: string): string {
  return new URL(value).origin
}

function appOrigin(): string {
  const publicUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() ?? ""
  if (publicUrl === "") throw new Error("NEXT_PUBLIC_APP_URL is missing")
  return origin(publicUrl)
}

export const mcpResourceUrl = mcpEndpoint(appOrigin())

export function createProcessAuth() {
  const env = parseServerEnv(process.env)
  const originValue = appOrigin()
  return createAuth(
    database,
    [...new Set([originValue, origin(env.BETTER_AUTH_URL)])],
    {
      mcpResourceUrl,
      appOrigin: originValue,
      stripeSecretKey: env.STRIPE_SECRET_KEY,
      stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET,
      stripePricePersonalMonthly: env.STRIPE_PRICE_PERSONAL_MONTHLY,
      stripePriceTeamSeatMonthly: env.STRIPE_PRICE_TEAM_SEAT_MONTHLY,
    }
  )
}

export const auth = createProcessAuth()
export type Session = ReturnType<typeof createProcessAuth>["$Infer"]["Session"]
