import { env as publicEnv } from "@/env"
import { authBasePath } from "@/lib/auth-path"
import { createAuth } from "./auth.config"
import { db } from "./db"
import { env } from "./env"

function origin(value: string) {
  return new URL(value).origin
}

export const auth = createAuth(db, [
  ...new Set([
    origin(publicEnv.NEXT_PUBLIC_APP_URL),
    origin(env.BETTER_AUTH_URL),
  ]),
])

export { authBasePath }
export type Session = typeof auth.$Infer.Session
