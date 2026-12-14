import { realtimePublicOrigin } from "@kompyutah/desktop"
import { vncDocumentContentSecurityPolicy } from "@/lib/security-headers"

export async function proxyVncAsset(
  request: Request,
  host: string,
  port: number,
  assetPath: string
): Promise<Response> {
  const incoming = new URL(request.url)
  const upstream = new URL(`http://${host}:${port}/${assetPath}`)
  upstream.search = incoming.search
  const method = request.method === "HEAD" ? "HEAD" : "GET"

  let upstreamResponse: Response
  try {
    upstreamResponse = await fetch(upstream, { method, redirect: "manual" })
  } catch {
    return Response.json(
      {
        code: "VNC_UPSTREAM_UNREACHABLE",
        message: "Desktop display is not reachable.",
      },
      { status: 502 }
    )
  }

  const headers = new Headers()
  const contentType = upstreamResponse.headers.get("content-type")
  if (contentType) headers.set("content-type", contentType)
  headers.set("cache-control", "private, no-store")
  headers.set("x-frame-options", "SAMEORIGIN")
  headers.set(
    "content-security-policy",
    vncDocumentContentSecurityPolicy(incoming.origin, realtimePublicOrigin())
  )

  return new Response(method === "HEAD" ? null : upstreamResponse.body, {
    status: upstreamResponse.status,
    headers,
  })
}
