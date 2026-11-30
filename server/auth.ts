import { env as publicEnv } from "@/env"
import { authBasePath } from "@/lib/auth-path"
import { createAuth } from "./auth.config"
import { db } from "./db"
import { env } from "./env"

function origin(value: string) {
  return new URL(value).origin
}

const appOrigin = origin(publicEnv.NEXT_PUBLIC_APP_URL)
const mcpResourceUrl = `${appOrigin}/api/mcp`

export const auth = createAuth(
  db,
  [...new Set([appOrigin, origin(env.BETTER_AUTH_URL)])],
  mcpResourceUrl
)

export { authBasePath, mcpResourceUrl }
export type Session = typeof auth.$Infer.Session
