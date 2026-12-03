import type { NextConfig } from "next"

import { PRIVATE_PATH_PREFIXES, securityHeaders } from "./lib/security-headers"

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
  serverExternalPackages: [
    "microsandbox",
    "@microsandbox/core",
    "@superradcompany/microsandbox-linux-x64-gnu",
  ],
  async headers() {
    const shared = securityHeaders(
      {
        NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
        BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
        E2B_SANDBOX_URL: process.env.E2B_SANDBOX_URL,
        MICROSANDBOX_VNC_HOST: process.env.MICROSANDBOX_VNC_HOST,
      },
      process.env.NODE_ENV
    )

    return [
      { source: "/:path*", headers: shared },
      { source: "/", headers: [...shared, ...describedBy] },
      { source: "/docs", headers: docsLinks },
      ...privateSources(),
    ]
  },
}

export default nextConfig
