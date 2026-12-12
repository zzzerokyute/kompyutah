import { GITHUB_URL } from "@/lib/github-url"

export const CONTACT_EMAIL = "contact@kompyutah.com"

function xAccount(label: string, handle: string) {
  const hostPath = `x.com/${handle}`
  return {
    label,
    href: `https://${hostPath}`,
    display: `@${handle} · ${hostPath}`,
    external: true,
  }
}

export const CONNECT_LINKS = [
  xAccount("x (kompyutah)", "getkompyutah"),
  xAccount("x (dev)", "0xkyute"),
  {
    label: "github",
    href: GITHUB_URL,
    display: GITHUB_URL.replace(/^https:\/\//, ""),
    external: true,
  },
  {
    label: "email",
    href: `mailto:${CONTACT_EMAIL}`,
    display: CONTACT_EMAIL,
    external: false,
  },
] as const
