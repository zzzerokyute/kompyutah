import { bypassAllowed, maintenanceEnabled } from "./gate"

export default {
  async fetch(request, env): Promise<Response> {
    if (await maintenanceEnabled(env)) {
      if (!bypassAllowed(request, env)) {
        const page = await env.ASSETS.fetch(new URL("/index.html", request.url))
        const headers = new Headers(page.headers)
        headers.set("cache-control", "no-store")
        headers.set("retry-after", "600")
        headers.set("x-kompyutah-maintenance", "on")
        return new Response(page.body, { status: 503, headers })
      }
    }

    return fetch(request)
  },
} satisfies ExportedHandler<Env>
