import { ArrowLeft } from "lucide-react"
import Link from "next/link"

import { CopySnippet } from "@/components/marketing/copy-snippet"
import { mcpClientGuides } from "@/lib/mcp-clients"
import { mcpUrl, pageMetadata } from "@/lib/site"

export const metadata = pageMetadata({
  title: "docs",
  description:
    "Connect Claude, Codex, ChatGPT, Gemini, Cursor, Grok, Hermes, VS Code, or Windsurf to your Kompyutah desktop over OAuth.",
  path: "/docs",
})

export default function DocsPage() {
  const endpoint = mcpUrl()
  const guides = mcpClientGuides(endpoint)

  return (
    <section className="py-12 sm:py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-1.5 font-mono text-xs text-[var(--fg-muted)] transition-colors hover:text-[var(--fg-ink)]"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          <span>back to kompyutah</span>
        </Link>

        <header className="max-w-2xl">
          <p className="font-mono text-[11px] tracking-wide text-[var(--accent-cobalt)] uppercase">
            mcp
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--fg-ink)] sm:text-4xl">
            connect an agent to your desktop.
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[var(--fg-muted)]">
            Point a client at this deployment&apos;s MCP endpoint. When it asks
            you to sign in, use X or an email code or link, then approve the
            request in the browser. Do not paste an API key.
          </p>
          <p className="mt-3 text-base leading-relaxed text-[var(--fg-muted)]">
            Claude is the Anthropic section: Claude Code runs on your machine,
            and Claude Desktop plus claude.ai connectors call the server from
            Anthropic&apos;s cloud. The later sections are OpenAI, Gemini,
            Cursor, Grok, Hermes Agent, VS Code, and Windsurf.
          </p>
        </header>

        <div className="mt-8">
          <CopySnippet filename="endpoint" code={endpoint} />
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[var(--fg-muted)]">
          OAuth metadata is already published at{" "}
          <span className="font-mono text-[12px] text-[var(--fg-ink)]">
            /.well-known/oauth-protected-resource
          </span>{" "}
          and{" "}
          <span className="font-mono text-[12px] text-[var(--fg-ink)]">
            /.well-known/oauth-authorization-server
          </span>
          . A CLI on your machine can use the URL above. Claude Desktop
          connectors and ChatGPT on the web call the server from their own
          cloud, so that URL has to be public HTTPS on port 443.
        </p>

        <div className="mt-12 space-y-8">
          {guides.map((guide) => (
            <article key={guide.id} id={guide.id} className="os-window">
              <div className="os-titlebar flex items-center justify-between px-4 py-2.5">
                <span className="font-mono text-[11px] text-[var(--fg-muted)]">
                  {guide.lab.toLowerCase()}
                </span>
                <a
                  href={guide.docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[11px] text-[var(--accent-cobalt)] underline-offset-4 hover:underline"
                >
                  official docs
                </a>
              </div>
              <div className="space-y-4 p-5 sm:p-6">
                <h2 className="text-xl font-semibold tracking-tight text-[var(--fg-ink)]">
                  {guide.name}
                </h2>
                <p className="text-sm leading-relaxed text-[var(--fg-muted)]">
                  {guide.summary}
                </p>
                <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-[var(--fg-ink)]">
                  {guide.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <div className="space-y-3">
                  {guide.snippets.map((snippet) => (
                    <CopySnippet
                      key={snippet.filename}
                      filename={snippet.filename}
                      code={snippet.code}
                    />
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
