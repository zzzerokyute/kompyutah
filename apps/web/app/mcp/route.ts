import { handleMcpRequest } from "@/server/routes/mcp"
import { noteApiFailure, noteAuthStatus } from "@/server/lib/observe"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function handle(request: Request): Promise<Response> {
  const path = new URL(request.url).pathname
  try {
    const response = await handleMcpRequest(request)
    noteAuthStatus(response.status, path)
    if (response.status === 500) {
      noteApiFailure({
        status: 500,
        path,
        summary: "MCP responded 500",
      })
    }
    return response
  } catch (error) {
    noteApiFailure({
      status: 500,
      path,
      summary: error instanceof Error ? error.message : "Unhandled MCP error",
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
