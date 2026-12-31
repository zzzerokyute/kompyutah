"use client"

import {
  ArrowUpRight,
  Check,
  CircleHelp,
  Copy,
  CreditCard,
  FolderOpen,
  Laptop,
  MousePointer2,
  Play,
  Plug,
  RotateCcw,
} from "lucide-react"
import Link from "next/link"
import { useState } from "react"

import { DESKTOP_IDLE_MINUTES } from "@kompyutah/desktop"
import { PLAN_CATALOG } from "@kompyutah/plans"

import { agentMarkPaths } from "@/components/marketing/agent-mark-paths"
import { ContractAddressChip } from "@/components/marketing/contract-address-chip"
import {
  Reveal,
  StaggerGroup,
  StaggerItem,
} from "@/components/marketing/motion-primitives"
import { Draggable, useStickers } from "@/components/marketing/sticker-drag"
import {
  CTA_CLASS,
  useMarketingSession,
  useSketchToast,
} from "@/components/marketing/shell"
import {
  copyPromptLabel,
  runCopyPrompt,
  type CopyPromptPhase,
} from "@/lib/agent-prompt"
import { formatUsd } from "@/lib/billing/price"

import styles from "./komi-landing.module.css"

const ASSETS = "/assets/landing/komi"
const DESKTOP_LOGIN = "/auth/sign-in?redirectTo=%2Fdesktop"
const BILLING_LOGIN = "/auth/sign-in?redirectTo=%2Fsettings%2Fbilling"
const SIGN_IN = "/auth/sign-in"
const AGENTS = [
  ["Claude Code", agentMarkPaths.claudecode],
  ["Codex", agentMarkPaths.openai],
  ["Cursor", agentMarkPaths.cursor],
  ["Gemini", agentMarkPaths.gemini],
  ["ChatGPT", agentMarkPaths.openai],
] as const
const FILES = [
  ["notes.md", "file-notes.svg"],
  ["design.fig", "file-design.svg"],
  ["build.zip", "file-build.svg"],
] as const

function TrafficLights() {
  return (
    <span className={styles.dots} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  )
}

function CatMark() {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 10 L7 5 L12 9 H20 L25 5 L27 10 V22 C27 24.2 25.2 26 23 26 H9 C6.8 26 5 24.2 5 22 Z" />
      <path d="M11 16.5 V17.5 M21 16.5 V17.5 M14.5 20 Q16 21.5 17.5 20" />
    </svg>
  )
}

function FileIcons({ labeled = false }: { labeled?: boolean }) {
  return (
    <div
      className={labeled ? styles.desktopFiles : styles.fileIcons}
      aria-hidden="true"
    >
      {FILES.map(([name, icon]) => (
        <div key={name}>
          <img src={`${ASSETS}/${icon}`} alt="" width={45} height={56} />
          {labeled ? <span>{name}</span> : null}
        </div>
      ))}
    </div>
  )
}

function CopyPromptButton({ prompt }: { prompt: string }) {
  const [phase, setPhase] = useState<CopyPromptPhase>("idle")
  return (
    <button
      type="button"
      className={styles.textAction}
      onClick={() => {
        void runCopyPrompt({
          prompt,
          writeText: (value) => navigator.clipboard.writeText(value),
          setPhase,
          schedule: (reset, delayMs) => window.setTimeout(reset, delayMs),
        })
      }}
    >
      <Copy aria-hidden="true" size={14} />
      <span aria-live="polite">{copyPromptLabel(phase)}</span>
    </button>
  )
}

function CopyMcpButton({ mcpUrl }: { mcpUrl: string }) {
  const [copied, setCopied] = useState(false)
  const toast = useSketchToast()

  async function copy() {
    try {
      await navigator.clipboard.writeText(mcpUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast("Copy manually", mcpUrl)
    }
  }

  return (
    <button type="button" onClick={copy} className={styles.textAction}>
      <Copy size={13} aria-hidden="true" />
      <span aria-live="polite">{copied ? "copied" : "copy MCP url"}</span>
    </button>
  )
}

function HeroArt() {
  const { dirty, reset } = useStickers()

  return (
    <figure className={styles.heroFigure}>
      <div className={styles.heroArt}>
        <div className={styles.artPaper} aria-hidden="true">
          <span>OPERATOR / KOMI</span>
          <CatMark />
        </div>
        <div
          className={styles.artWindow}
          aria-label="Illustration of files on a cloud desktop"
        >
          <div className={styles.chrome}>
            <TrafficLights />
            <span>agent-desktop / files</span>
            <span aria-hidden="true">—</span>
          </div>
          <div className={styles.windowContent}>
            <span className={styles.windowPath}>$HOME/workspace</span>
            <FileIcons labeled />
            <span className={styles.saved}>
              <Check size={12} aria-hidden="true" /> files saved
            </span>
          </div>
        </div>
        <div className={styles.heroNote} aria-hidden="true">
          her own desktop!
          <svg viewBox="0 0 100 44" fill="none">
            <path
              d="M3 3Q46 32 89 30M89 30L72 15M89 30L72 43"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <Draggable ariaHidden className={styles.heroMascot}>
          <img
            src={`${ASSETS}/Komi-Charcoal-Peace.webp`}
            alt=""
            width={927}
            height={765}
            draggable={false}
            fetchPriority="high"
          />
        </Draggable>
        <span className={styles.operatorTag}>
          <i aria-hidden="true" /> komi.exe · operator
        </span>
        {dirty ? (
          <button type="button" className={styles.resetSticker} onClick={reset}>
            <RotateCcw size={13} aria-hidden="true" /> reset sticker
          </button>
        ) : null}
      </div>
      <figcaption>
        Komi making a peace sign · desktop illustration{" "}
        <span className={styles.dragHint}>· drag Komi to move her</span>
      </figcaption>
    </figure>
  )
}

function SectionHead({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof Play
  title: string
  text?: string
}) {
  return (
    <div className={styles.sectionHead}>
      <span className={styles.sectionIcon} aria-hidden="true">
        <Icon size={18} strokeWidth={1.8} />
      </span>
      <h2>{title}</h2>
      {text ? <p>{text}</p> : null}
    </div>
  )
}

function Demo() {
  return (
    <section id="demo" className={styles.section}>
      <Reveal>
        <SectionHead
          icon={Play}
          title="one prompt. a real result."
          text="Watch an agent work through its own cloud desktop, then see what it made."
        />
      </Reveal>
      <Reveal delay={0.08} className={styles.demoWindow}>
        <div className={styles.chrome}>
          <TrafficLights />
          <span>opencode — cloud desktop</span>
          <span>recorded demo</span>
        </div>
        <video
          controls
          playsInline
          preload="none"
          poster="/assets/landing/demo-reel.jpeg"
          src="/demo.mp4"
          aria-label="Recorded OpenCode demonstration on a Kompyutah cloud desktop"
        >
          <a href="/demo.mp4">Watch the recorded product demo</a>
        </video>
        <div className={styles.demoFooter}>
          <span>prompt → agent action → finished artifact</span>
          <span>recorded on the cloud desktop</span>
        </div>
      </Reveal>
    </section>
  )
}

function HowItWorks({ mcpUrl }: { mcpUrl: string }) {
  return (
    <section id="how-it-works" className={styles.section}>
      <Reveal>
        <SectionHead
          icon={Laptop}
          title="your laptop stays yours."
          text="One cloud desktop, from the first connection to the next task."
        />
      </Reveal>
      <StaggerGroup className={styles.flow} stagger={0.08}>
        <StaggerItem>
          <article>
            <span className={styles.step}>
              <Plug size={14} aria-hidden="true" /> connect
            </span>
            <div className={styles.flowVisual}>
              <div className={styles.codeWindow}>
                <span>mcp server</span>
                <code>{mcpUrl}</code>
                <CopyMcpButton mcpUrl={mcpUrl} />
              </div>
            </div>
            <h3>plug in your agent.</h3>
            <p>
              Connect your MCP-compatible client to your desktop and authorize
              through OAuth.
            </p>
            <Link className={styles.inlineLink} href="/docs">
              connection guide <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </article>
        </StaggerItem>
        <StaggerItem>
          <article id="sandbox">
            <span className={styles.step}>
              <FolderOpen size={14} aria-hidden="true" /> work
            </span>
            <div className={styles.flowVisual}>
              <FileIcons />
            </div>
            <h3>let it use the desktop.</h3>
            <p>
              Files, the browser profile and tools live on a separate cloud
              machine. Saved files persist across idle pauses.
            </p>
          </article>
        </StaggerItem>
        <StaggerItem>
          <article id="live-view">
            <span className={styles.step}>
              <MousePointer2 size={14} aria-hidden="true" /> take over
            </span>
            <div
              className={`${styles.flowVisual} ${styles.takeover}`}
              aria-hidden="true"
            >
              <MousePointer2 size={56} strokeWidth={1.4} />
              <span className={styles.tag}>take over</span>
            </div>
            <h3>step in when needed.</h3>
            <p>
              Watch live and take control in the browser, then hand the desktop
              back to the agent.
            </p>
          </article>
        </StaggerItem>
      </StaggerGroup>
      <Reveal className={styles.compare}>
        <div className={styles.compareArt}>
          <span className={styles.compareNote} aria-hidden="true">
            not my mouse, please…
          </span>
          <img
            src={`${ASSETS}/Komi-Charcoal-Unimpressed.webp`}
            alt="Komi looking unimpressed with her arms crossed"
            width={814}
            height={761}
            loading="lazy"
          />
        </div>
        <div className={styles.compareCopy}>
          <span className={styles.step}>THE POINT</span>
          <h3>stop sharing your mouse.</h3>
          <p>
            A separate workspace means your agent can use its own mouse,
            keyboard and files instead of taking over yours.
          </p>
          <dl>
            <div>
              <dt>your laptop</dt>
              <dd>
                yours <Check size={16} aria-hidden="true" />
              </dd>
            </div>
            <div>
              <dt>cloud desktop</dt>
              <dd>
                your agent&apos;s <Check size={16} aria-hidden="true" />
              </dd>
            </div>
          </dl>
        </div>
      </Reveal>
    </section>
  )
}

function FeatureList({ features }: { features: readonly string[] }) {
  return (
    <ul className={styles.featureList}>
      {features.map((feature) => (
        <li key={feature}>
          <Check className={styles.featureCheck} size={15} aria-hidden="true" />{" "}
          <span>{feature}</span>
        </li>
      ))}
    </ul>
  )
}

function Pricing({ signedIn }: { signedIn: boolean }) {
  const free = PLAN_CATALOG.free
  const personal = PLAN_CATALOG.personal
  return (
    <section id="pricing" className={styles.section}>
      <Reveal>
        <SectionHead
          icon={CreditCard}
          title="pay like a normal person."
          text="Start free. Upgrade Personal when you're ready."
        />
      </Reveal>
      <StaggerGroup className={styles.pricing} stagger={0.08}>
        <StaggerItem>
          <article className={styles.priceCard}>
            <h3>FREE</h3>
            <div className={styles.price}>
              {formatUsd(free.priceMonthlyCents)}
            </div>
            <p className={styles.pricePeriod}>free forever · no card needed</p>
            <hr />
            <FeatureList
              features={[
                `1 persistent cloud desktop · pauses after ${DESKTOP_IDLE_MINUTES} minutes idle`,
                `${free.dailyMcpCallsLimit?.toLocaleString("en-US")} MCP calls per day`,
                `${free.maxSnapshots} snapshot · ${free.auditRetentionDays}-day audit list`,
                "live view and takeover",
              ]}
            />
            <Link className={CTA_CLASS} href={signedIn ? "/desktop" : SIGN_IN}>
              {signedIn ? "open desktop" : "start free"}{" "}
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </article>
        </StaggerItem>
        <StaggerItem>
          <article className={`${styles.priceCard} ${styles.selected}`}>
            <div className={styles.planHeader}>
              <h3>PERSONAL</h3>
              <span className={styles.recommended}>recommended</span>
            </div>
            <div className={styles.price}>
              {formatUsd(personal.priceMonthlyCents)}
            </div>
            <p className={styles.pricePeriod}>/month + tax by card</p>
            <div className={styles.altPrice}>or 74,000 $KOMP / month</div>
            <hr />
            <FeatureList
              features={[
                `1 persistent cloud desktop · pauses after ${DESKTOP_IDLE_MINUTES} minutes idle`,
                "unlimited MCP calls per day",
                `${personal.maxSnapshots} snapshots · ${personal.auditRetentionDays}-day audit list`,
                "live view and takeover",
                "cancel a card plan anytime · access until period end",
              ]}
            />
            <Link
              className={CTA_CLASS}
              href={signedIn ? "/settings/billing" : BILLING_LOGIN}
            >
              {signedIn ? "upgrade to personal" : "sign in to upgrade"}{" "}
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </article>
        </StaggerItem>
        <StaggerItem>
          <article className={styles.priceCard}>
            <h3>TEAM</h3>
            <div className={`${styles.price} ${styles.later}`}>later</div>
            <p className={styles.pricePeriod}>coming later</p>
            <hr />
            <p className={styles.muted}>
              Planned: one desktop per member, shared watch and team controls.
            </p>
            <span className={styles.disabled}>coming later</span>
          </article>
        </StaggerItem>
      </StaggerGroup>
      <Reveal className={styles.billingNote}>
        <p>
          Available payment methods and current offers are confirmed in billing
          settings. <Link href="/legal/terms">terms</Link> ·{" "}
          <Link href="/legal/refunds">refund policy</Link>
        </p>
        <div className={styles.contract}>
          <ContractAddressChip />
          <Link href="/links">
            official links <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </Reveal>
    </section>
  )
}

const FAQS = [
  [
    "what is kompyutah?",
    "A persistent cloud desktop your AI agent drives through one MCP endpoint. Saved files and the browser profile live on that desktop instead of on your laptop.",
  ],
  [
    "what happens when the desktop is idle?",
    `The desktop pauses after ${DESKTOP_IDLE_MINUTES} minutes idle. Files and the browser profile stay on disk. Open tabs and terminal processes do not resume; the browser starts on a blank page.`,
  ],
  [
    "which agents work with it?",
    "Any client that supports remote MCP servers, including Claude Code, Claude Desktop, Codex, ChatGPT, Cursor, Gemini CLI, Grok, Hermes, VS Code, and Windsurf. Add the MCP endpoint and authorize with OAuth.",
  ],
  [
    "is my desktop and data private?",
    "Each account has an isolated desktop with its own disk and browser profile. The machine is 2 vCPU, 1536 MiB of RAM, and an 8 GiB disk. You can pause your desktop or save and restore snapshots from your desktop page.",
  ],
  [
    "how does live view and human takeover work?",
    "Open your desktop page to watch live in the browser. Take over to use the mouse and keyboard yourself. While you hold control, mutating tools stay blocked. Screenshot, browser, and UI reads still run, except during a pending 2FA, passkey, or SSO help request.",
  ],
  [
    "is there a free plan?",
    `Yes, no card needed. Free includes one cloud desktop, ${PLAN_CATALOG.free.dailyMcpCallsLimit?.toLocaleString("en-US")} MCP calls per day, ${PLAN_CATALOG.free.maxSnapshots} snapshot and a ${PLAN_CATALOG.free.auditRetentionDays}-day audit list. Tool calls pause when the daily limit is reached, until the count resets at 00:00 UTC.`,
  ],
  [
    "are paid plans available?",
    `Personal is ${formatUsd(PLAN_CATALOG.personal.priceMonthlyCents)} a month by card, plus tax, or 74,000 $KOMP a month. Check your billing settings for available payment methods and current offers. Team is coming later.`,
  ],
] as const

function Faq() {
  return (
    <section id="faq" className={styles.section}>
      <Reveal>
        <SectionHead icon={CircleHelp} title="little things you might ask." />
      </Reveal>
      <Reveal className={styles.faq}>
        {FAQS.map(([question, answer], index) => (
          <details key={question} open={index === 0 ? true : undefined}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </Reveal>
      <Reveal>
        <p className={styles.faqMore}>
          Still curious? <Link href="/docs">Read the docs</Link> or{" "}
          <Link href="/links">reach out through official links</Link>.
        </p>
      </Reveal>
    </section>
  )
}

export function KomiLanding({
  prompt,
  mcpUrl,
}: {
  prompt: string
  mcpUrl: string
}) {
  const { isSignedIn } = useMarketingSession()
  const desktopHref = isSignedIn ? "/desktop" : DESKTOP_LOGIN

  return (
    <div className={styles.root}>
      <div className={styles.container}>
        <section className={styles.hero} aria-labelledby="komi-hero-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              <span className={styles.tag}>public preview</span> DESKTOP FOR
              AGENTS
            </p>
            <h1 id="komi-hero-title">
              give your agent
              <br className={styles.heroBreak} /> its own <span>computer.</span>
            </h1>
            <p className={styles.lead}>
              A persistent cloud desktop for your AI agent. Its own files,
              browser, and tools. Your laptop stays yours.
            </p>
            <div className={styles.actions}>
              <Link className={CTA_CLASS} href={desktopHref}>
                open your desktop
              </Link>
              <a className={CTA_CLASS} href="#demo">
                <Play size={15} fill="currentColor" aria-hidden="true" /> watch
                the demo
              </a>
            </div>
            <p className={styles.micro}>
              free to try · no card needed · one MCP connection
            </p>
            <div className={styles.heroLinks}>
              <CopyPromptButton prompt={prompt} />
              <Link href="/docs" className={styles.inlineLink}>
                read the docs <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
            </div>
            <div className={styles.heroContract}>
              <ContractAddressChip />
            </div>
          </div>
          <HeroArt />
        </section>
        <Reveal className={styles.compat}>
          <span>WORKS WITH YOUR AGENT</span>
          <ul aria-label="Example compatible agents">
            {AGENTS.map(([label, path]) => (
              <li key={label}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={path} fill="currentColor" />
                </svg>
                {label}
              </li>
            ))}
            <li>+ any compatible MCP client</li>
          </ul>
        </Reveal>
        <Demo />
        <HowItWorks mcpUrl={mcpUrl} />
        <Pricing signedIn={isSignedIn} />
        <Faq />
        <section className={styles.final}>
          <Reveal className={styles.finalCopy}>
            <span className={styles.step}>READY WHEN YOU ARE</span>
            <h2>
              shut the laptop.
              <br />
              the files stay on the desktop.
            </h2>
            <div className={styles.actions}>
              <Link className={CTA_CLASS} href={desktopHref}>
                open your desktop
              </Link>
              <CopyPromptButton prompt={prompt} />
            </div>
            <p className={styles.micro}>free to try · no card needed</p>
          </Reveal>
          <img
            src={`${ASSETS}/Komi-Charcoal-Excited.webp`}
            alt="Komi excited, fists raised"
            width={878}
            height={759}
            loading="lazy"
          />
        </section>
      </div>
    </div>
  )
}
