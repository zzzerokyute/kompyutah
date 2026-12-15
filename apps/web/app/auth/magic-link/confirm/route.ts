import { authBasePath } from "@kompyutah/auth/paths"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

function requestOrigin(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-host")
  const host =
    (forwarded ?? request.headers.get("host") ?? "").split(",")[0]?.trim() ?? ""
  if (host !== "") {
    const proto = (request.headers.get("x-forwarded-proto") ?? "http")
      .split(",")[0]
      ?.trim()
    return `${proto}://${host}`
  }
  return new URL(request.url).origin
}

function sameOriginCallback(value: string, origin: string): string {
  if (value.trim() === "") return `${origin}/`
  try {
    const url = new URL(value, origin)
    if (url.origin !== origin) return `${origin}/`
    if (url.protocol !== "http:" && url.protocol !== "https:")
      return `${origin}/`
    return url.toString()
  } catch {
    return `${origin}/`
  }
}

export function GET(request: Request) {
  const origin = requestOrigin(request)
  const url = new URL(request.url)
  const token = url.searchParams.get("token") ?? ""
  const callbackURL = sameOriginCallback(
    url.searchParams.get("callbackURL") ?? "",
    origin
  )
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Continue</title></head>
<body>
<main>
<h1>Continue signing in</h1>
<p>This link has not been used yet.</p>
<form method="post" action="/auth/magic-link/confirm">
<input type="hidden" name="token" value="${escapeHtml(token)}">
<input type="hidden" name="callbackURL" value="${escapeHtml(callbackURL)}">
<button type="submit">Continue</button>
</form>
</main>
</body>
</html>`
  return new Response(html, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
  })
}

export async function POST(request: Request) {
  const origin = requestOrigin(request)
  const form = await request.formData()
  const token = String(form.get("token") ?? "")
  const callbackURL = sameOriginCallback(
    String(form.get("callbackURL") ?? ""),
    origin
  )
  if (token === "") {
    return new Response("This sign-in link is no longer valid.", {
      status: 400,
    })
  }
  const verify = new URL(`${authBasePath}/magic-link/verify`, origin)
  verify.searchParams.set("token", token)
  verify.searchParams.set("callbackURL", callbackURL)
  const response = await fetch(verify, {
    redirect: "manual",
    headers: {
      accept: "text/html",
      cookie: request.headers.get("cookie") ?? "",
    },
  })
  const headers = new Headers()
  for (const cookie of response.headers.getSetCookie?.() ?? []) {
    headers.append("set-cookie", cookie)
  }
  const location = response.headers.get("location")
  if (location && response.status >= 300 && response.status < 400) {
    const failed = new URL(location, origin).searchParams.has("error")
    if (failed) {
      return new Response("This sign-in link is no longer valid.", {
        status: 400,
        headers,
      })
    }
    headers.set("location", location)
    return new Response(null, { status: response.status, headers })
  }
  return new Response("This sign-in link is no longer valid.", {
    status: 400,
    headers,
  })
}
