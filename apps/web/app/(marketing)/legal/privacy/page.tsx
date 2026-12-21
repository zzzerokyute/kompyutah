import { LegalDoc } from "@/components/marketing/legal-doc"
import { pageMetadata } from "@/lib/site"

export const metadata = pageMetadata({
  absoluteTitle: "Kompyutah privacy policy",
  description:
    "How Kompyutah handles account data, cloud desktops, and audit logs.",
  path: "/legal/privacy",
})

export default function PrivacyPage() {
  return (
    <LegalDoc
      activeTab="privacy"
      filename="privacy.md"
      title="privacy policy"
      subtitle="how kompyutah handles your account details, isolated cloud desktop state, and session audit logs."
      lastUpdated="Dec 20, 2026"
    >
      <section>
        <h2>1. information we collect</h2>
        <p>
          When you sign up for Kompyutah, we collect only the information needed
          to operate your account and provision your dedicated cloud desktop:
        </p>
        <ul>
          <li>
            <strong>Account &amp; authentication data:</strong> your email
            address, display name, and, if you sign in with X, the identifiers
            on that X profile. You can sign in with X, an email code, or an
            email link. Password sign-up is not offered.
          </li>
          <li>
            <strong>Billing metadata:</strong> plan tier, seat count, how a plan
            was paid (card or $KOMP), and the date it is paid through. Personal
            is paid with $KOMP today. Those payments are public transactions on
            Robinhood Chain. Card billing is coming later. When it is available,
            full payment card numbers are handled by our card payment provider
            and are never stored on Kompyutah servers.
          </li>
          <li>
            <strong>Workspace &amp; operational telemetry:</strong> desktop
            lifecycle state (running, paused, snapshot IDs), daily MCP tool-call
            counts, and session audit records.
          </li>
        </ul>
      </section>

      <section>
        <h2>2. isolated cloud desktops &amp; vnc streaming</h2>
        <p>
          Each user&apos;s cloud desktop runs in its own isolated virtual
          machine with its own home directory, Chromium profile on disk, and
          saved checkpoints.
        </p>
        <p className="mt-2.5">
          The live desktop view is sent over an authenticated connection so you
          can watch your desktop. Teammates can watch a shared desktop. Taking
          control of someone else&apos;s desktop needs a team plan, which is not
          available yet. Kompyutah does not sell, share, or use your private
          desktop files, browser sessions, or live view frames to train
          third-party AI models.
        </p>
      </section>

      <section>
        <h2>3. audit trail retention</h2>
        <p>
          The desktop audit list uses your active plan&apos;s window. Older rows
          stay in the database. The list hides them. Current accounts are on the
          free window:
        </p>
        <ul>
          <li>
            <strong>Free:</strong> 7 days in the audit list.
          </li>
          <li>
            <strong>Personal:</strong> 30 days in the audit list, when that plan
            is active.
          </li>
          <li>
            <strong>Team:</strong> 90 days in the audit list, when that plan is
            active.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. third-party subprocessors</h2>
        <p>
          We rely on vetted infrastructure and service providers strictly to
          deliver the product, including on-chain $KOMP payments for Personal
          billing, cloud/virtualization infrastructure for hosting isolated
          desktops, and any OAuth provider you explicitly authorize (such as X /
          Twitter). Card billing is coming later and will use a card payment
          provider.
        </p>
      </section>

      <section>
        <h2>5. deletion, export &amp; your rights</h2>
        <p>
          You can pause your desktop and delete desktop snapshots from your
          desktop page. To request full account deletion or a copy of your
          personal data, email{" "}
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
