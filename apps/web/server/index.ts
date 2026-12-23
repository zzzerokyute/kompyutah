import "@/env.server"
import { Elysia } from "elysia"
import { auth } from "./auth"
import { isDisabledEmailCredentialRequest } from "./lib/email-credential"
import { billingRoutes } from "./routes/billing"
import { desktopRoutes } from "./routes/desktop"
import { example } from "./routes/example/index"
import { handleMcpRequest } from "./routes/mcp"
import { vaultRoutes } from "./routes/vault"

const forwardAuth = ({ request }: { request: Request }) => {
  if (isDisabledEmailCredentialRequest(request.url)) {
    return new Response(
      JSON.stringify({
        code: "EMAIL_PASSWORD_DISABLED",
        message:
          "Password sign-up is closed. Sign in with X, an email code, or an existing password.",
      }),
      {
        status: 404,
        headers: { "content-type": "application/json" },
      }
    )
  }
  return auth.handler(request)
}

export const app = new Elysia({ prefix: "/api" })
  .all("/auth", { parse: "none" }, forwardAuth)
  .all("/auth/*", { parse: "none" }, forwardAuth)
  .all("/mcp", { parse: "none" }, ({ request }) => handleMcpRequest(request))
  .use(desktopRoutes)
  .use(billingRoutes)
  .use(vaultRoutes)
  .use(example)
