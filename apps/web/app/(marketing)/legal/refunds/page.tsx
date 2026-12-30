import { LegalDoc } from "@/components/marketing/legal-doc"
import { pageMetadata } from "@/lib/site"

export const metadata = pageMetadata({
  absoluteTitle: "Kompyutah refunds and cancellation",
  description:
    "How Personal card subscriptions renew, cancel, and qualify for a refund.",
  path: "/legal/refunds",
})

export default function RefundsPage() {
  return (
    <LegalDoc
      activeTab="refunds"
      filename="refunds.md"
      title="refunds and cancellation"
      subtitle="how personal card subscriptions renew, cancel, and qualify for a refund."
      lastUpdated="Dec 30, 2026"
    >
      <section>
        <h2>1. renewal and cancellation</h2>
        <p>
          Personal card subscriptions renew automatically every calendar month
          until you cancel. You can cancel at any time from your billing
          settings. Cancellation stops future charges, and you keep access until
          the end of the period you already paid for.
        </p>
      </section>

      <section>
        <h2>2. refunds</h2>
        <p>
          You can request a full refund of your first card payment within 7 days
          of purchase, once per account, by emailing{" "}
          <a
            href="mailto:contact@kompyutah.com"
            className="text-[var(--accent-cobalt)] underline underline-offset-4"
          >
            contact@kompyutah.com
          </a>
          . A full refund ends the refunded access and cancels that
          subscription. Renewal payments are not refunded, and cancelling does
          not give a partial refund for unused time. Duplicate charges are
          refunded in full. These terms do not limit any rights you have under
          applicable law.
        </p>
      </section>

      <section>
        <h2>3. failed payments and plan changes</h2>
        <p>
          If a card payment fails, access lasts until the period you already
          paid for ends. Update the card from billing settings. To move from
          card to $KOMP, cancel the card subscription and wait until card access
          ends. To move from $KOMP to card, wait until the $KOMP period ends.
        </p>
      </section>

      <section>
        <h2>4. account deletion</h2>
        <p>
          Deleting an account cancels any card subscription immediately. Unused
          time is not refunded, unless the first card payment still qualifies
          for a refund. If the card subscription cannot be cancelled, deletion
          waits. Questions go to{" "}
          <a
            href="mailto:contact@kompyutah.com"
            className="text-[var(--accent-cobalt)] underline underline-offset-4"
          >
            contact@kompyutah.com
          </a>
          .
        </p>
      </section>
    </LegalDoc>
  )
}
