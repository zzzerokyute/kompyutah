import "server-only"
import { cleanEnv, str, url } from "envalid"

export const env = cleanEnv(process.env, {
  NODE_ENV: str({
    choices: ["development", "production"],
    default: "development",
  }),
  BETTER_AUTH_URL: url(),
  BETTER_AUTH_SECRET: str(),
  TWITTER_CLIENT_ID: str({ default: "" }),
  TWITTER_CLIENT_SECRET: str({ default: "" }),
  DATABASE_URL: url(),
  DESKTOP_RUNTIME: str({ choices: ["e2b"], default: "e2b" }),
  E2B_API_URL: str({ default: "" }),
  E2B_API_KEY: str({ default: "" }),
  E2B_SANDBOX_URL: str({ default: "" }),
  E2B_DESKTOP_TEMPLATE: str({ default: "base" }),
  STRIPE_SECRET_KEY: str({ default: "" }),
  STRIPE_WEBHOOK_SECRET: str({ default: "" }),
  STRIPE_PRICE_PERSONAL_MONTHLY: str({ default: "" }),
  STRIPE_PRICE_TEAM_SEAT_MONTHLY: str({ default: "" }),
})
