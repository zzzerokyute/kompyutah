"use client"

import {
  AppWindow,
  Camera,
  FileText,
  Folder,
  HardDrive,
  Maximize2,
  Music,
  MonitorSmartphone,
  Plug,
  Terminal,
} from "lucide-react"
import { motion } from "motion/react"

import {
  Reveal,
  StaggerGroup,
  StaggerItem,
} from "@/components/marketing/motion-primitives"
import { Draggable } from "@/components/marketing/sticker-drag"
import {
  ChromeStar,
  FloatDeco,
  Orbit,
  PixelSticker,
  SectionHead,
  Stamp,
  Tape,
} from "@/components/landing/section-bits"

const FEATURES = [
  {
    bar: "persistent.window",
    icon: HardDrive,
    title: "persistent home & profile",
    desc: "after an idle pause the desktop wakes with every file and login exactly where the agent left them.",
    meta: "disk · snapshot · 8gb",
    card: "bg-[var(--k-aqua-top)] border-k-deep-blue",
    barClass:
      "bg-[var(--k-indigo-soft)] border-[var(--k-aqua-mid)] text-k-deep-blue",
    iconTile: "bg-k-highlight border-k-orange text-k-orange",
    metaColor: "text-k-orange",
  },
  {
    bar: "agent.window",
    icon: Plug,
    title: "wire any agent in a minute",
    desc: "drop one mcp url into cursor, claude or codex and the same VM answers all of them.",
    meta: "mcp · sse · json-rpc",
    card: "bg-[var(--k-highlight-soft)] border-k-highlight",
    barClass: "bg-[var(--k-highlight-soft)] border-k-highlight text-k-ink/75",
    iconTile: "bg-k-highlight border-k-traffic-yellow text-black/75",
    metaColor: "text-k-ink/60",
  },
  {
    bar: "liveview.window",
    icon: MonitorSmartphone,
    title: "live view, right in the browser",
    desc: "watch the agent work through a real browser, or take the wheel and finish the job yourself.",
    meta: "vnc · live view · shared cursor",
    card: "bg-k-success-tint border-k-success",
    barClass: "bg-k-success-tint border-k-success text-k-success",
    iconTile: "bg-k-surface border-k-success text-k-success",
    metaColor: "text-k-success",
  },
] as const

const SIDEBAR_FILES = [
  { name: "~/projects", icon: Folder },
  { name: "~/screenshots", icon: Folder },
  { name: "notes.md", icon: FileText },
  { name: "agent.log", icon: FileText },
  { name: "secrets.env", icon: FileText },
] as const

const DOCK_ICONS = [Folder, Terminal, AppWindow, Camera, Music] as const

export function FeaturesSection() {
  return (
    <section
      id="features"
      className="relative overflow-hidden bg-k-surface landing-section"
    >
      <img
        aria-hidden
        src="/assets/landing/silhouette.jpeg"
        alt=""
        className="pointer-events-none absolute -top-[84px] right-0 hidden h-[380px] w-[430px] rotate-2 object-cover opacity-[0.14] mix-blend-multiply lg:block"
      />

      <div className="landing-container relative">
        <SectionHead
          pill="♪ FEATURES ♪"
          pillClass="border-[var(--k-aqua-mid)] bg-k-aqua-top text-k-deep-blue"
          title="a desktop that survives a closed tab"
          sub="every window keeps its place, every login stays signed in, and the wall hasn't changed since you left. three things make that real."
        />

        <StaggerGroup
          stagger={0.08}
          className="mt-10 grid gap-5 md:mt-12 md:grid-cols-3"
        >
          {FEATURES.map((feature) => {
            const Icon = feature.icon
            return (
              <StaggerItem key={feature.bar} className="h-full">
                <motion.article
                  whileHover={{ y: -5 }}
                  transition={{ type: "spring", stiffness: 320, damping: 24 }}
                  className={`group flex h-full flex-col overflow-hidden rounded-lg border shadow-[0_4px_12px_#00000014] ${feature.card}`}
                >
                  <div
                    className={`flex h-7 items-center justify-between border-b px-2.5 ${feature.barClass}`}
                  >
                    <span className="flex items-center gap-1">
                      <span className="block size-[7px] rounded-full bg-[#FF5F57]" />
                      <span className="block size-[7px] rounded-full bg-[#FEBC2E]" />
                      <span className="block size-[7px] rounded-full bg-[#28C840]" />
                    </span>
                    <span className="font-mono text-[10px] leading-none">
                      {feature.bar}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col gap-2.5 px-4 pt-4 pb-5 md:px-[18px]">
                    <span
                      className={`flex size-[30px] items-center justify-center rounded-[4px] border transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 ${feature.iconTile}`}
                    >
                      <Icon className="size-[15px]" aria-hidden />
                    </span>
                    <h3 className="text-[20px] leading-[1.4] font-medium tracking-[-0.03em] text-k-ink">
                      {feature.title}
                    </h3>
                    <p className="text-[13px] leading-[1.2] text-k-ink/60">
                      {feature.desc}
                    </p>
                    <span
                      className={`mt-auto pt-1 font-mono text-[10px] leading-normal ${feature.metaColor}`}
                    >
                      {feature.meta}
                    </span>
                  </div>
                </motion.article>
              </StaggerItem>
            )
          })}
        </StaggerGroup>

        {/* Live view preview */}
        <Reveal delay={0.15} className="relative mt-10 md:mt-14">
          <Draggable
            ariaHidden
            className="absolute top-[120px] right-[4%] z-30 hidden h-6 rotate-2 items-center rounded-full border border-[var(--k-aqua-mid)] bg-k-aqua-top px-2.5 font-mono text-[10px] leading-none whitespace-nowrap text-k-deep-blue shadow-[0_2px_2px_#0000001F] lg:flex"
          >
            ♪ zero lost windows
          </Draggable>
          <FloatDeco className="top-1/2 -left-5 hidden lg:block" duration={7}>
            <Stamp
              label="SYS.OK"
              color="var(--k-success)"
              className="-rotate-4"
            />
          </FloatDeco>
          <FloatDeco
            className="top-16 -right-4 hidden md:block"
            delay={1}
            duration={6.5}
          >
            <PixelSticker kind="folder" className="rotate-[5deg]" />
          </FloatDeco>
          <FloatDeco
            className="-top-10 left-6 hidden lg:block"
            delay={0.5}
            duration={8}
          >
            <Draggable ariaHidden className="w-fit">
              <span className="flex size-14 rotate-[-5deg] items-center justify-center rounded-full border border-k-deep-blue bg-k-aqua-top font-mono text-lg text-k-blue shadow-[0_2px_2px_#0000001F]">
                ♡
              </span>
            </Draggable>
          </FloatDeco>
          <ChromeStar
            size={24}
            className="absolute top-20 left-2 hidden lg:block"
          />
          <ChromeStar
            size={18}
            className="absolute top-64 -right-3 hidden lg:block"
          />
          <Orbit
            color="var(--k-deep-blue)"
            className="-bottom-5 left-6 hidden rotate-[8deg] md:block"
          />
          <Tape
            className="top-0 left-10 -rotate-[8deg]"
            color="var(--k-highlight)"
          />
          <Tape
            className="top-0 right-10 rotate-[8deg]"
            color="var(--k-aqua-mid)"
          />
          <span className="pointer-events-none absolute inset-3 hidden rounded-lg border border-k-deep-blue/60 md:block" />

          <div className="relative overflow-hidden rounded-xl border border-k-border bg-k-surface shadow-[0_10px_24px_#0000001F]">
            <img
              aria-hidden
              src="/assets/landing/live-wallpaper.jpeg"
              alt=""
              className="absolute inset-0 size-full object-cover"
            />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.35)_0%,rgba(251,248,239,0.15)_55%,rgba(42,111,181,0.18)_100%)]" />

            <div className="relative z-10 flex h-[360px] flex-col sm:h-[392px]">
              <div className="flex h-8 items-center justify-between border-b border-k-border bg-k-surface px-3.5">
                <span className="flex items-center gap-2.5">
                  <span className="flex items-center gap-1">
                    <span className="block size-[7px] rounded-full bg-[#FF5F57]" />
                    <span className="block size-[7px] rounded-full bg-[#FEBC2E]" />
                    <span className="block size-[7px] rounded-full bg-[#28C840]" />
                  </span>
                  <span className="font-mono text-[10px] leading-none text-k-ink/60">
                    komp@cloud — live view · hana is driving ♡
                  </span>
                </span>
                <span className="hidden items-center gap-2.5 font-mono text-[10px] leading-none text-k-ink/40 sm:flex">
                  1920 x 1080 · live view
                  <Maximize2 className="size-2.5" aria-hidden />
                </span>
              </div>

              <div className="relative flex flex-1">
                <aside className="relative z-10 hidden w-56 shrink-0 flex-col justify-between border-r border-k-border bg-k-surface p-3.5 md:flex">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-mono text-[8px] leading-none text-k-ink/30">
                      WORKSPACE
                    </span>
                    {SIDEBAR_FILES.map((file) => {
                      const FileIcon = file.icon
                      return (
                        <span
                          key={file.name}
                          className="flex items-center gap-1.5 font-mono text-[10px] leading-normal text-k-ink/75"
                        >
                          <FileIcon
                            className="size-[11px] shrink-0 text-k-ink/40"
                            aria-hidden
                          />
                          {file.name}
                        </span>
                      )
                    })}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <span className="font-mono text-[8px] leading-none text-k-ink/40">
                      DISK 6.2 / 8 GB
                    </span>
                    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-k-ink/12">
                      <span className="block h-full w-[42%] rounded-full bg-k-blue" />
                    </span>
                  </div>
                </aside>

                <div className="relative flex-1">
                  <span className="absolute top-3.5 right-4 flex h-[22px] items-center gap-[5px] rounded-full border border-k-border bg-k-surface px-[9px] font-mono text-[8px] leading-none text-k-ink/60">
                    <span className="block size-[5px] animate-pulse rounded-full bg-k-success" />
                    2 cpu · 1.5 gb · 8 gb disk ♪
                  </span>

                  <motion.div
                    animate={{ y: [0, -6, 0], rotate: [-3, -1, -3] }}
                    transition={{
                      duration: 6,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="absolute top-[110px] left-4 z-20 w-[196px] sm:left-10"
                  >
                    <Draggable
                      ariaHidden
                      className="border border-k-border bg-k-highlight px-3 py-2.5 shadow-[0_4px_12px_#00000014]"
                    >
                      <p className="font-hand text-[20px] leading-none text-black">
                        still running ^__^
                      </p>
                      <p className="mt-1 font-mono text-[8px] leading-[1.4] text-black/75">
                        your laptop can sleep. this one is in the cloud.
                      </p>
                    </Draggable>
                  </motion.div>

                  <div className="absolute bottom-[18px] left-1/2 z-10 flex h-11 w-[300px] -translate-x-1/2 items-center justify-center gap-3 rounded-lg border border-white bg-k-surface px-3 shadow-[0_4px_12px_#00000014]">
                    {DOCK_ICONS.map((DockIcon, index) => (
                      <DockIcon
                        key={index}
                        className="size-[18px] text-k-ink/60"
                        aria-hidden
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
