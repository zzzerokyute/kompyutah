import { Hero } from "@/components/marketing/hero"
import { Pricing } from "@/components/marketing/pricing"
import { Sandbox } from "@/components/marketing/sandbox"

const cards = [
  {
    title: "1. Full GUI + X11/Wayland Display",
    body: "Agents see and click real pixels—not just fragile DOM selectors. Run full Chrome, VS Code, Figma, or legacy desktop apps inside an isolated virtual display.",
    note: "resolution: 1920x1080x24 // xdotool + vision ready",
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
    title: "2. Sub-Second VM Snapshots",
    body: "Fork, rewind, and branch entire desktop states like git commits. Let 20 parallel agents explore different UI paths from the exact same logged-in browser state.",
    note: 'kompyutah.snapshot.fork("auth-state-v2") // 140ms',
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
    title: "3. Zero-Config Firecracker Sandboxes",
    body: "Hardware-level microVM isolation for every agent session. No more praying your LLM doesn't wipe your SSH keys or leak local environment variables.",
    note: "kernel: dedicated-guest // egress-firewall: true",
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
    title: "4. Multiplayer Human-in-the-Loop",
    body: "Agent stuck on a 2FA prompt or weird CAPTCHA? Jump into the low-latency WebRTC stream anytime, take the wheel with your mouse, and hand control right back.",
    note: "webrtc://stream.kompyutah.dev/session-live",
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
              Built for agents that click, type & break things.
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
