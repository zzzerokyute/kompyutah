import path from "node:path"
import { fileURLToPath } from "node:url"
import type { NextConfig } from "next"

import {
  PRIVATE_PATH_PREFIXES,
  transportSecurityHeaders,
} from "./lib/security-headers"

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
)

const noindex = [
  {
    key: "X-Robots-Tag",
    value: "noindex, nofollow",
  },
]

const describedBy = [
  {
    key: "Link",
    value: '</llms.txt>; rel="describedby"',
  },
]

const docsLinks = [
  {
    key: "Link",
    value:
      '</docs.md>; rel="alternate"; type="text/markdown", </llms.txt>; rel="describedby"',
  },
]

function privateSources() {
  return PRIVATE_PATH_PREFIXES.flatMap((prefix) => [
    { source: prefix, headers: noindex },
    { source: `${prefix}/:path*`, headers: noindex },
  ])
}

const nextConfig: NextConfig = {
  outputFileTracingRoot: repoRoot,
  turbopack: {
    root: repoRoot,
  },
  serverExternalPackages: [
    "nats",
    "winston",
    "winston-daily-rotate-file",
    "@kompyutah/observability",
  ],
  async headers() {
    const shared = transportSecurityHeaders({
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    })

    return [
      { source: "/:path*", headers: shared },
      { source: "/", headers: [...shared, ...describedBy] },
      { source: "/docs", headers: docsLinks },
      ...privateSources(),
    ]
  },
}

export default nextConfig
