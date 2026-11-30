import "@/env.server"
import { Elysia } from "elysia"
import { auth } from "./auth"
import { example } from "./routes/example/index"

const forwardAuth = ({ request }: { request: Request }) => auth.handler(request)

export const app = new Elysia({ prefix: "/api" })
  .all("/auth", { parse: "none" }, forwardAuth)
  .all("/auth/*", { parse: "none" }, forwardAuth)
  .use(example)
