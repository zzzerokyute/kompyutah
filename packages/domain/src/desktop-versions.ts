export type DesktopImageRelease = {
  readonly version: string
  readonly label: string
  readonly summary: string
  readonly highlights: readonly string[]
}

export type DesktopImageUpdate = {
  currentVersion: string
  latestVersion: string
  available: boolean
  summary: string
  highlights: string[]
}

export const LEGACY_DESKTOP_VERSION = "1"

export const DESKTOP_IMAGE_RELEASES: readonly DesktopImageRelease[] = [
  {
    version: "1",
    label: "v1",
    summary: "Initial Paper/Ink cloud desktop.",
    highlights: ["Chrome with CDP", "Openbox + Quickshell", "mise runtimes"],
  },
  {
    version: "2",
    label: "v2",
    summary:
      "Non-root agent user, Alacritty live theme, macOS-style dock, and office/CLI tools.",
    highlights: [
      "Runs as non-root agent with passwordless sudo",
      "Alacritty terminal synced live with Paper/Ink",
      "macOS-style dock and Mousepad Notes",
      "LibreOffice, Evince, ffmpeg, gh, pandoc, xclip, and wmctrl",
      "Persistent home volume for lossless future updates",
    ],
  },
  {
    version: "3",
    label: "v3",
    summary: "Desktop maintenance runs with limited privileges.",
    highlights: ["Only startup and home import can request elevation"],
  },
]

export function latestDesktopRelease(
  overrideVersion?: string
): DesktopImageRelease {
  const override = overrideVersion?.trim()
  if (override) {
    const matched = DESKTOP_IMAGE_RELEASES.find(
      (release) => release.version === override
    )
    if (matched) return matched
    return {
      version: override,
      label: `v${override}`,
      summary: `Desktop image ${override}.`,
      highlights: [],
    }
  }
  return DESKTOP_IMAGE_RELEASES[DESKTOP_IMAGE_RELEASES.length - 1]!
}

export function describeDesktopUpdate(
  currentVersion: string | null | undefined,
  overrideVersion?: string
): DesktopImageUpdate {
  const current = currentVersion?.trim() || LEGACY_DESKTOP_VERSION
  const latest = latestDesktopRelease(overrideVersion)
  return {
    currentVersion: current,
    latestVersion: latest.version,
    available: current !== latest.version,
    summary: latest.summary,
    highlights: [...latest.highlights],
  }
}
