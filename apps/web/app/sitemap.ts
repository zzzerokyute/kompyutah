import type { MetadataRoute } from "next"

import { absoluteUrl, PUBLIC_PATHS } from "@/lib/site"

const LAST_MODIFIED = new Date("2026-12-19")

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.map((path) => ({
    url: absoluteUrl(path),
    lastModified: LAST_MODIFIED,
    priority: path === "/" ? 1 : 0.6,
  }))
}
