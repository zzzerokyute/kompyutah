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
 * A disabled card rail is omitted, not greyed out. Team with card off is a
 * coming-soon state. Two columns stay when both rails are on the page.
 */
export function checkoutRails(input: CheckoutRailsInput): CheckoutRails {
  const showCard = input.cardEnabled
  const showTeamComingSoon = input.plan === "team" && !input.cardEnabled
  const showKomp = !showTeamComingSoon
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
