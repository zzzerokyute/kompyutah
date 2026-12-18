const WEI_PER_KOMP = BigInt("1000000000000000000")
const BPS = 10_000

/** The card price less the $KOMP discount, in cents. */
export function kompPriceCents(cardPriceCents: number, discountBps: number) {
  return Math.round((cardPriceCents * (BPS - discountBps)) / BPS)
}

/** "$19" for whole dollars, "$15.20" otherwise. */
export function formatUsd(cents: number): string {
  const whole = cents % 100 === 0
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100)
}

/** The discount in percent, for a badge. */
export function formatDiscount(discountBps: number): string {
  return `${discountBps / 100}% off`
}

/** pricePerMonth times months, in wei. */
export function kompTotalWei(pricePerMonth: string, months: number): bigint {
  return BigInt(pricePerMonth) * BigInt(months)
}

/**
 * An 18-decimal token amount in KOMP, with at most `fractionDigits` decimals.
 * A price rounds up, so the amount shown is never below the amount charged.
 * A balance rounds down, so the amount shown is never above what is held.
 */
export function formatKomp(
  amountWei: string | bigint,
  fractionDigits = 4,
  round: "up" | "down" = "up"
): string {
  const wei = BigInt(amountWei)
  const step = WEI_PER_KOMP / BigInt(10) ** BigInt(fractionDigits)
  const rounded =
    ((round === "up" ? wei + step - BigInt(1) : wei) / step) * step
  const whole = rounded / WEI_PER_KOMP
  const fraction = (rounded % WEI_PER_KOMP)
    .toString()
    .padStart(18, "0")
    .slice(0, fractionDigits)
    .replace(/0+$/, "")
  const grouped = whole.toLocaleString("en-US")
  return fraction ? `${grouped}.${fraction}` : grouped
}
