export type CheckoutPlan = "personal" | "team"

export type CheckoutRailsInput = {
  plan: CheckoutPlan
  cardEnabled: boolean
  kompEnabled: boolean
  kompPaysPersonal: boolean
}

export type CheckoutRails = {
  showCard: boolean
  showKomp: boolean
  showTeamComingSoon: boolean
  columns: 1 | 2
}

/**
 * Which checkout panels the billing page shows.
 * A disabled card rail is omitted, not greyed out. Team stays closed even
 * when the card rail is on. Two columns stay when both Personal rails are
 * on the page.
 */
export function checkoutRails(input: CheckoutRailsInput): CheckoutRails {
  const teamClosed = input.plan === "team"
  const showCard = input.cardEnabled && !teamClosed
  const showTeamComingSoon = teamClosed
  const showKomp = !teamClosed
  const panels =
    Number(showCard) + Number(showKomp) + Number(showTeamComingSoon)
  return {
    showCard,
    showKomp,
    showTeamComingSoon,
    columns: panels >= 2 ? 2 : 1,
  }
}

export function kompPaysPersonal<
  T extends { enabled: true; plans: readonly string[] },
>(komp: T | { enabled: false }): komp is T {
  return komp.enabled && komp.plans.includes("personal")
}
