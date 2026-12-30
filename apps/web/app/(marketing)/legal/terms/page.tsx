import { LegalDoc } from "@/components/marketing/legal-doc"
import { pageMetadata } from "@/lib/site"

export const metadata = pageMetadata({
  absoluteTitle: "Kompyutah terms of service",
  description:
    "Terms for using Kompyutah cloud desktops and the MCP endpoint, including acceptable use and plans.",
  path: "/legal/terms",
})

export default function TermsPage() {
  return (
    <LegalDoc
      activeTab="terms"
      filename="terms.md"
      title="terms of service"
      subtitle="rules for using kompyutah cloud desktops and mcp endpoints."
      lastUpdated="Dec 20, 2026"
    >
      <section>
        <h2>1. the service</h2>
        <p>
          Kompyutah provides persistent, isolated Linux cloud desktops
          accessible over an authenticated Model Context Protocol (MCP) endpoint
          and live browser VNC. By creating an account or connecting an AI
          client, you agree to these terms.
        </p>
      </section>

      <section>
        <h2>2. accounts &amp; mcp credentials</h2>
        <p>
          You are responsible for safeguarding your account credentials and
          OAuth tokens. The MCP URL is this deployment&apos;s shared /mcp
          endpoint. Anyone holding your active MCP token or session can drive
          your cloud desktop and access websites signed in inside that desktop.
          Notify us immediately at{" "}
          <a
            href="mailto:contact@kompyutah.com"
            className="text-[var(--accent-cobalt)] underline underline-offset-4"
          >
            contact@kompyutah.com
          </a>{" "}
          if you suspect unauthorized access.
        </p>
      </section>

      <section>
        <h2>3. acceptable use</h2>
        <p>
          You may not use Kompyutah cloud desktops or MCP endpoints to perform
          harmful, abusive, or unlawful activity, including:
        </p>
        <ul>
          <li>
            Unauthorized access, vulnerability scanning, DDoS attacks, or
            credential stuffing against external networks or accounts.
          </li>
          <li>
            Cryptocurrency mining, botnets, malware distribution, or automated
            spam campaigns.
          </li>
          <li>
            Attempting to escape desktop isolation or interfere with other
            users&apos; workloads or host infrastructure.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. plans, trials &amp; billing</h2>
        <p>
          Kompyutah currently offers a free plan with 1000 MCP tool calls per
          day. The desktop pauses after 20 minutes idle. Personal is available
          now by card at $19 a month, plus tax at checkout, or with $KOMP. Card
          subscriptions renew every calendar month until you cancel from billing
          settings. Cancellation and refunds are described at{" "}
          <a
            href="/legal/refunds"
            className="text-[var(--accent-cobalt)] underline underline-offset-4"
          >
            /legal/refunds
          </a>
          . Team plans are coming later.
        </p>
      </section>

      <section>
        <h2>5. suspension &amp; termination</h2>
        <p>
          We may suspend or terminate accounts that violate these terms, exceed
          abusive resource patterns, or create security risks for the platform.
          You may stop using the service and delete your account at any time
          from security settings, or by emailing{" "}
          <a
            href="mailto:contact@kompyutah.com"
            className="text-[var(--accent-cobalt)] underline underline-offset-4"
          >
            contact@kompyutah.com
          </a>
          . Account deletion cancels any card subscription first.
        </p>
      </section>

      <section>
        <h2>6. limitation of liability &amp; contact</h2>
        <p>
          To the maximum extent permitted by law, Kompyutah is not liable for
          indirect, incidental, or consequential damages, or for loss of data or
          third-party account disruptions caused by automated agent actions.
          Questions regarding these terms can be sent to{" "}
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
