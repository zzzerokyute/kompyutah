import { Hero } from "@/components/marketing/hero"
import { Pricing } from "@/components/marketing/pricing"
import { Sandbox } from "@/components/marketing/sandbox"

const cards = [
  {
    title: "1. One desktop, one user",
    body: "Each person gets a persistent cloud desktop. Files, logins, and the agent's working memory stay on that machine instead of scattering across laptops.",
    note: "scope: per-user // lifetime: persistent",
    alt: false,
    icon: (
      <svg
        viewBox="0 0 64 64"
        className="charcoal-stroke h-10 w-10 fill-none stroke-current"
        strokeWidth="2.8"
        strokeLinecap="round"
      >
        <rect x="8" y="10" width="48" height="34" rx="4" />
        <path d="M22 52 L42 52 M32 44 L32 52" />
        <path d="M18 27 Q32 16 46 27 Q32 38 18 27 Z" />
        <circle cx="32" cy="27" r="4" fill="currentColor" />
      </svg>
    ),
  },
  {
    title: "2. One MCP endpoint",
    body: "The agent drives that desktop through a single MCP endpoint: open apps, click, type, and run commands without a local install on the user's machine.",
    note: "transport: mcp // tools: desktop",
    alt: true,
    icon: (
      <svg
        viewBox="0 0 64 64"
        className="charcoal-stroke h-10 w-10 fill-none stroke-current"
        strokeWidth="2.8"
        strokeLinecap="round"
      >
        <circle cx="18" cy="18" r="6" />
        <circle cx="18" cy="46" r="6" />
        <circle cx="46" cy="32" r="6" />
        <path d="M18 24 L18 40 M24 18 C34 18, 34 32, 40 32" />
      </svg>
    ),
  },
  {
    title: "3. Watch it in the browser",
    body: "The same session is on a VNC stream in the browser. You can see what the agent is doing, step in when it stalls, and leave an audit trail behind.",
    note: "view: vnc-browser // audit: on",
    alt: true,
    icon: (
      <svg
        viewBox="0 0 64 64"
        className="charcoal-stroke h-10 w-10 fill-none stroke-current"
        strokeWidth="2.8"
        strokeLinecap="round"
      >
        <path d="M32 8 L52 16 V32 C52 45 32 56 32 56 C32 56 12 45 12 32 V16 Z" />
        <path d="M24 32 L30 38 L42 25" />
      </svg>
    ),
  },
  {
    title: "4. Off the personal computer",
    body: "Running the agent on someone's own machine is risky, hard to audit, and splits memory between sessions. The work stays on the cloud desktop instead.",
    note: "host: cloud-desktop // local-agent: false",
    alt: false,
    icon: (
      <svg
        viewBox="0 0 64 64"
        className="charcoal-stroke h-10 w-10 fill-none stroke-current"
        strokeWidth="2.8"
        strokeLinecap="round"
      >
        <path d="M12 12 L22 38 L27 27 L38 22 Z" />
        <path d="M34 30 L42 52 L46 43 L55 39 Z" />
      </svg>
    ),
  },
]

export default function Page() {
  return (
    <>
      <Hero />
      <div className="my-2 w-full overflow-hidden">
        <svg
          viewBox="0 0 1200 24"
          preserveAspectRatio="none"
          className="charcoal-stroke h-5 w-full fill-none stroke-current"
          strokeWidth="2.5"
        >
          <path d="M0 12 Q 30 4, 60 12 T 120 12 T 180 12 T 240 12 T 300 12 T 360 12 T 420 12 T 480 12 T 540 12 T 600 12 T 660 12 T 720 12 T 780 12 T 840 12 T 900 12 T 960 12 T 1020 12 T 1080 12 T 1140 12 T 1200 12" />
        </svg>
      </div>
      <Sandbox />
      <section id="architecture" className="py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-12">
            <span className="font-mono rounded-full border-2 border-current px-3 py-1 text-xs tracking-widest uppercase">
              Architecture
            </span>
            <h2 className="font-sketch mt-4 text-3xl font-bold sm:text-5xl">
              A cloud desktop the agent can keep, drive, and show.
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            {cards.map((card) => (
              <div
                key={card.title}
                className={`${card.alt ? "sketch-box-alt" : "sketch-box"} hover-wobble flex flex-col justify-between p-6 sm:p-8`}
              >
                <div>
                  <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-current">
                    {card.icon}
                  </div>
                  <h3 className="font-sketch mb-2 text-2xl font-bold">
                    {card.title}
                  </h3>
                  <p className="font-hand text-xl leading-relaxed opacity-90">
                    {card.body}
                  </p>
                </div>
                <div className="mt-5 border-t border-dashed border-current pt-3 font-mono text-xs opacity-75">
                  {card.note}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <Pricing />
    </>
  )
}
