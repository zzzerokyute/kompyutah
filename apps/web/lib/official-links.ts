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
    label: "coinmarketcap",
    href: "https://dex.coinmarketcap.com/token/robinhood/0x11582724a2ff273b156a88e349b453c6c4288ab4/",
    display: "dex.coinmarketcap.com/token/robinhood/0x1158…8ab4",
    external: true,
  },
  {
    label: "coingecko",
    href: "https://www.coingecko.com/en/coins/kompyutah",
    display: "coingecko.com/en/coins/kompyutah",
    external: true,
  },
  {
    label: "email",
    href: `mailto:${CONTACT_EMAIL}`,
    display: CONTACT_EMAIL,
    external: false,
  },
] as const
