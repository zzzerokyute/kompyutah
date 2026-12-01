import "@/env.server"
import { Elysia } from "elysia"
import { auth } from "./auth"
import { billingRoutes } from "./routes/billing"
import { desktopRoutes } from "./routes/desktop"
import { example } from "./routes/example/index"
import { handleMcpRequest } from "./routes/mcp"

const forwardAuth = ({ request }: { request: Request }) => auth.handler(request)

export const app = new Elysia({ prefix: "/api" })
  .all("/auth", { parse: "none" }, forwardAuth)
  .all("/auth/*", { parse: "none" }, forwardAuth)
  .all("/mcp", { parse: "none" }, ({ request }) => handleMcpRequest(request))
  .use(desktopRoutes)
  .use(billingRoutes)
  .use(example)
