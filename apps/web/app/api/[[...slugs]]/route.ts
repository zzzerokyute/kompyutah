import { app } from "@/server"
import { noteApiFailure, noteAuthStatus } from "@/server/lib/observe"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function handle(request: Request): Promise<Response> {
  const path = new URL(request.url).pathname
  try {
    const response = await app.fetch(request)
    noteAuthStatus(response.status, path)
    if (response.status === 500) {
      noteApiFailure({
        status: response.status,
        path,
        summary: `API responded ${response.status}`,
      })
    }
    return response
  } catch (error) {
    noteApiFailure({
      status: 500,
      path,
      summary: error instanceof Error ? error.message : "Unhandled API error",
    })
    throw error
  }
}

export const GET = handle
export const POST = handle
export const PUT = handle
export const DELETE = handle
export const PATCH = handle
export const OPTIONS = handle
export const HEAD = handle
export const TRACE = handle
export const CONNECT = handle
export const MERGE = handle
export const COPY = handle
export const LOCK = handle
export const UNLOCK = handle
export const PROPFIND = handle
