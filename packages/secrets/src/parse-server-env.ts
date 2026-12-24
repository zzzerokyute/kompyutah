import { cleanEnv, num, str, url, type CleanedEnv } from "envalid"

import { DESKTOP_IDLE_MS_DEFAULT } from "@kompyutah/domain"

const serverEnvSpec = {
  NODE_ENV: str({
    choices: ["development", "production"],
    default: "development",
  }),
  BETTER_AUTH_URL: url(),
  BETTER_AUTH_SECRET: str(),
  TWITTER_CLIENT_ID: str({ default: "" }),
  TWITTER_CLIENT_SECRET: str({ default: "" }),
  DATABASE_URL: url(),
  DESKTOP_RUNTIME: str({
    choices: ["e2b", "microsandbox"],
    default: "microsandbox",
  }),
  MICROSANDBOX_DESKTOP_IMAGE: str({ default: "kompyutah-desktop:local" }),
  MICROSANDBOX_DESKTOP_MEMORY_MIB: num({ default: 1536 }),
  MICROSANDBOX_DESKTOP_CPUS: num({ default: 2 }),
  MICROSANDBOX_VNC_HOST: str({ default: "127.0.0.1" }),
  MICROSANDBOX_VNC_BIND: str({ default: "127.0.0.1" }),
  DESKTOP_RECONCILE_MS: num({ default: 60_000 }),
  DESKTOP_IDLE_MS: num({ default: DESKTOP_IDLE_MS_DEFAULT }),
  DESKTOP_MAX_RUNNING: num({ default: 7 }),
  DESKTOP_MEMORY_HEADROOM_MIB: num({ default: 2048 }),
  E2B_API_URL: str({ default: "" }),
  E2B_API_KEY: str({ default: "" }),
  E2B_SANDBOX_URL: str({ default: "" }),
  E2B_DESKTOP_TEMPLATE: str({ default: "base" }),
  PAYMENT_SERVICE_URL: str({ default: "" }),
  PAYMENT_SERVICE_TOKEN: str({ default: "" }),
  VAULT_SERVICE_URL: str({ default: "" }),
  VAULT_SERVICE_TOKEN: str({ default: "" }),
}

export type ServerEnv = CleanedEnv<typeof serverEnvSpec>

export function parseServerEnv(
  source: Record<string, string | undefined>
): ServerEnv {
  return cleanEnv(source, serverEnvSpec)
}
