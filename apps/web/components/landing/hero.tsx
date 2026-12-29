"use client"

import { RotateCcw } from "lucide-react"
import {
  AnimatePresence,
  motion,
  useScroll,
  useTransform,
  type Variants,
} from "motion/react"
import Link from "next/link"
import { useRef, useState } from "react"

import {
  SPRING_GENTLE,
  SPRING_SNAPPY,
} from "@/components/marketing/motion-primitives"
import { Shine } from "@/components/landing/section-bits"
import { useSketchToast } from "@/components/marketing/shell"
import { OperatorIdMascot } from "@/components/marketing/mascot-canvas"
import { TOKEN_CONTRACT_ADDRESS } from "@/lib/token"
import { Draggable, useStickers } from "@/components/marketing/sticker-drag"
import {
  copyPromptLabel,
  runCopyPrompt,
  type CopyPromptPhase,
} from "@/lib/agent-prompt"

const CONTRACT_ADDRESS = TOKEN_CONTRACT_ADDRESS
const MCP_SNIPPET = `{
  "mcpServers": {
    "kompyutah": {
      "url": "https://kompyutah.com/mcp"
    }
  }
}`

const WINDOW =
  "rounded-xl border-[0.83px] border-[var(--border-subtle)] bg-k-surface shadow-[0_1px_2px_#161b220D,0_12px_20px_#161b2224]"
const WINDOW_BAR =
  "absolute flex items-center justify-between border-b-[0.83px] border-[var(--border-subtle)] bg-k-chrome"
const MONO_10 =
  "font-mono text-[10px] leading-[15px] whitespace-nowrap text-k-muted"

const containerVariants: Variants = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.08, delayChildren: 0.08 },
  },
}

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: SPRING_GENTLE },
}

const COPY_ICONS = {
  prompt: {
    size: 14,
    back: {
      left: 4.667,
      top: 4.667,
      size: 8.167,
      radius: 1.167,
      stroke: 1.167,
      offset: -0.583,
    },
    front: { left: 1.167, top: 1.167, size: 8.167, color: "#161b22" },
    path: "M1.167 8.75q-.355 0-.681-.139-.314-.133-.556-.375-.242-.241-.375-.555-.138-.326-.138-.681v-5.833q0-.355 .138-.681 .133-.314 .375-.556 .242-.242 .556-.375 .326-.138 .681-.138h5.833q.355 0 .681 .138 .314 .133 .555 .375 .242 .242 .375 .556 .139 .326 .139 .681 0 .116-.044 .223-.045 .107-.127 .189-.082 .082-.189 .127-.107 .044-.223 .044-.116 0-.224-.044-.107-.045-.189-.127-.082-.082-.126-.189-.045-.107-.045-.223 0-.24-.172-.412-.171-.172-.411-.172h-5.833q-.24 0-.412 .172-.172 .172-.172 .412v5.833q0 .24 .172 .411 .172 .172 .412 .172 .116 0 .223 .045 .107 .044 .189 .126 .082 .082 .127 .189 .044 .108 .044 .224 0 .116-.044 .223-.045 .107-.127 .189-.082 .082-.189 .127-.107 .044-.223 .044z",
  },
  ca: {
    size: 12,
    back: { left: 4, top: 4, size: 7, radius: 1, stroke: 1, offset: -0.5 },
    front: { left: 1, top: 1, size: 7, color: "#5c6776" },
    path: "M1 7.5q-.304 0-.584-.119-.268-.114-.476-.321-.207-.208-.321-.476-.119-.28-.119-.584v-5q0-.304 .119-.584 .114-.268 .321-.476 .208-.207 .476-.321 .28-.119 .584-.119h5q.304 0 .584 .119 .268 .114 .476 .321 .207 .208 .321 .476 .119 .28 .119 .584 0 .099-.038 .191-.038 .092-.108 .163-.071 .07-.163 .108-.092 .038-.191 .038-.099 0-.191-.038-.092-.038-.163-.108-.07-.071-.108-.163-.038-.092-.038-.191 0-.205-.147-.353-.148-.147-.353-.147h-5q-.205 0-.353 .147-.147 .148-.147 .353v5q0 .205 .147 .353 .148 .147 .353 .147 .099 0 .191 .038 .092 .038 .163 .108 .07 .071 .108 .163 .038 .092 .038 .191 0 .099-.038 .191-.038 .092-.108 .163-.071 .07-.163 .108-.092 .038-.191 .038z",
  },
  mcp: {
    size: 10.26,
    back: {
      left: 3.42,
      top: 3.42,
      size: 5.985,
      radius: 0.855,
      stroke: 0.855,
      offset: -0.427,
    },
    front: { left: 0.855, top: 0.855, size: 5.985, color: "#5c6776" },
    path: "M.855 6.413q-.26 0-.499-.102-.23-.098-.407-.275-.177-.177-.275-.407-.102-.239-.102-.499v-4.275q0-.26 .102-.499 .098-.23 .275-.407 .177-.177 .407-.275 .239-.102 .499-.102h4.275q.26 0 .499 .102 .23 .098 .407 .275 .177 .177 .275 .407 .102 .239 .102 .499-.001 .085-.033 .164-.033 .078-.093 .138-.06 .06-.138 .093-.079 .033-.164 .033-.085 0-.164-.033-.078-.033-.138-.093-.06-.06-.093-.138-.033-.079-.033-.164 0-.176-.125-.302-.126-.125-.302-.125h-4.275q-.176 0-.302 .125-.125 .126-.125 .302v4.275q0 .176 .125 .302 .126 .125 .302 .125 .085 0 .164 .033 .078 .033 .138 .093 .06 .06 .093 .138 .033 .079 .033 .164 0 .085-.033 .164-.033 .078-.093 .138-.06 .06-.138 .093-.079 .032-.164 .033z",
  },
} as const

function CopyIcon({ variant }: { variant: keyof typeof COPY_ICONS }) {
  const icon = COPY_ICONS[variant]
  return (
    <span
      aria-hidden
      style={{
        position: "relative",
        display: "block",
        flexShrink: 0,
        overflow: "hidden",
        width: icon.size,
        height: icon.size,
      }}
    >
      <span
        style={{
          position: "absolute",
          left: icon.back.left,
          top: icon.back.top,
          width: icon.back.size,
          height: icon.back.size,
          borderRadius: icon.back.radius,
          outline: `${icon.back.stroke}px solid ${icon.front.color}`,
          outlineOffset: icon.back.offset,
          boxSizing: "border-box",
          zIndex: 0,
        }}
      />
      <svg
        viewBox={`0 0 ${icon.front.size} ${icon.front.size}`}
        preserveAspectRatio="none"
        style={{
          position: "absolute",
          left: icon.front.left,
          top: icon.front.top,
          width: icon.front.size,
          height: icon.front.size,
          overflow: "visible",
          zIndex: 1,
        }}
      >
        <path d={icon.path} fill={icon.front.color} />
      </svg>
    </span>
  )
}

function Squiggle() {
  return (
    <span
      className="relative block h-4 w-7 shrink-0 overflow-hidden"
      aria-hidden
    >
      <svg
        viewBox="0 0 19.636 9.009"
        preserveAspectRatio="none"
        style={{
          position: "absolute",
          left: 2.36,
          top: 2.91,
          width: 19.636,
          height: 9.009,
          overflow: "visible",
        }}
      >
        <path
          d="M.128 8.085q2.525 .505 5.186 .065 2.501-.415 5.036-1.648 2.392-1.163 4.685-2.991 2.179-1.737 4.109-3.942 .086-.098 .202-.156 .117-.057 .247-.066 .13-.009 .253 .033 .123 .042 .221 .127 .098 .086 .156 .203 .058 .117 .066 .246 .009 .13-.033 .254-.041 .123-.127 .221-2.007 2.294-4.278 4.104-2.407 1.918-4.928 3.144-2.706 1.317-5.396 1.762-2.896 .48-5.655-.072-.128-.025-.236-.098-.108-.072-.181-.181-.072-.108-.097-.236-.025-.127 0-.255 .026-.128 .098-.236 .073-.108 .181-.18 .108-.073 .236-.098 .128-.025 .255 0z"
          fill="var(--k-crimson)"
        />
      </svg>
      <svg
        viewBox="0 0 5.818 5.818"
        preserveAspectRatio="none"
        style={{
          position: "absolute",
          left: 16.91,
          top: 2.18,
          width: 5.818,
          height: 5.818,
          overflow: "visible",
        }}
      >
        <path
          d="M-.081 .078l5.818-.727q.129-.017 .255 .018 .125 .034 .228 .114 .103 .08 .167 .193 .065 .114 .081 .243 .002 .02 .003 .04 .002 .021 .002 .041 0 .02-.002 .041-.001 .02-.003 .04l-.728 5.818q-.016 .13-.08 .243-.064 .113-.167 .193-.103 .08-.229 .114-.125 .035-.254 .019-.129-.016-.243-.081-.113-.064-.193-.167-.08-.103-.114-.228-.035-.126-.019-.255l.728-5.818 .649 .081 .081 .649-5.818 .728q-.129 .016-.255-.019-.125-.034-.228-.114-.103-.08-.167-.193-.064-.113-.08-.243-.017-.129 .018-.254 .034-.126 .114-.229 .08-.102 .193-.167 .114-.064 .243-.08z"
          fill="var(--k-crimson)"
        />
      </svg>
    </span>
  )
}

function Dots({ size = 8.27, gap = 3.73 }: { size?: number; gap?: number }) {
  return (
    <span className="flex shrink-0 items-center" style={{ gap }}>
      {["#ff5f57", "#febc2e", "#28c840"].map((color) => (
        <span
          key={color}
          className="block rounded-full"
          style={{ width: size, height: size, background: color }}
        />
      ))}
    </span>
  )
}

function Floating({
  children,
  className,
  delay = 0,
  duration = 6,
  distance = 8,
  enterDelay = 0.25,
  hidden,
}: {
  children: React.ReactNode
  className: string
  delay?: number
  duration?: number
  distance?: number
  enterDelay?: number
  interactive?: boolean
  hidden?: boolean
}) {
  return (
    <Draggable
      ariaHidden={hidden}
      float={{ delay, duration, distance, wiggle: 1.1 }}
      className={`absolute z-20 ${className}`}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ ...SPRING_GENTLE, delay: enterDelay }}
      >
        {children}
      </motion.div>
    </Draggable>
  )
}

function PolaroidCard() {
  const [overlayHint, setOverlayHint] = useState("round frames")

  return (
    <div className="relative h-[313px] w-[214px] rotate-[-2deg]">
      <div className="absolute top-[289px] left-[10px] flex h-6 w-[214px] items-center gap-[3.3px] pl-2">
        <span className="font-hand text-base leading-6 whitespace-nowrap text-k-crimson">
          click portrait to doodle
        </span>
        <Squiggle />
      </div>
      <div className="absolute top-0 left-0 h-[283px] w-[214px]">
        <div className="absolute top-0 left-[213.88px] flex h-3 w-[138px] origin-top-left rotate-90 flex-col justify-end pt-3 font-hand text-xs leading-[12px] tracking-[0.3px] whitespace-nowrap text-k-pen">
          証明写真 // kompyutah-01
        </div>
        <motion.div
          whileHover={{ y: -4, scale: 1.03 }}
          whileTap={{ scale: 0.98 }}
          transition={SPRING_SNAPPY}
          className={`absolute top-[0.7px] left-0 h-[283px] w-[194px] overflow-hidden ${WINDOW}`}
        >
          <div
            className={`top-[0.86px] left-[0.86px] h-7 w-[192px] px-2.5 ${WINDOW_BAR}`}
          >
            <Dots />
            <span className={MONO_10}>operator_id.png</span>
          </div>
          <div className="absolute top-[28.67px] left-[1.83px] flex w-[192px] flex-col p-1.5">
            <OperatorIdMascot
              variant="portrait"
              onOverlayHint={setOverlayHint}
            />
          </div>
          <div className="absolute top-[258.43px] left-[9.85px] flex h-6 w-[192px] items-center justify-between border-t-[0.83px] border-[var(--border-subtle)] px-2.5">
            <span className={MONO_10}>4.0 × 3.0cm</span>
            <span className={`${MONO_10} !text-k-crimson`}>{overlayHint}</span>
          </div>
        </motion.div>
      </div>
    </div>
  )
}

function McpWindow({
  snippet,
  copied,
  onCopy,
}: {
  snippet: string
  copied: boolean
  onCopy: () => void
}) {
  return (
    <div className="relative h-[171px] w-[312px] rotate-[1.5deg]">
      <div className={`absolute inset-0 overflow-hidden ${WINDOW}`}>
        <div
          className={`top-[0.85px] left-[4.46px] h-8 w-[310px] px-3 ${WINDOW_BAR}`}
        >
          <Dots size={8.21} gap={3.79} />
          <span className={MONO_10}>Cursor mcp.json</span>
          <motion.button
            type="button"
            onClick={onCopy}
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            aria-label="Copy MCP configuration"
            className="flex h-[19px] w-[50px] items-center gap-[3.67px] rounded-[4px] px-1.5 py-0.5 font-mono text-[10px] leading-[15px] text-k-muted transition-colors hover:text-k-ink"
          >
            <CopyIcon variant="mcp" />
            <span>{copied ? "copied" : "copy"}</span>
          </motion.button>
        </div>
        <pre className="absolute top-[32.67px] left-[0.85px] flex h-[138px] w-[310px] flex-col overflow-hidden px-3 pt-[13.14px] pb-[21.76px] font-mono text-[10px] leading-4 whitespace-pre text-k-ink">
          {snippet}
        </pre>
      </div>
    </div>
  )
}

function FolderSticker() {
  return (
    <motion.div
      whileHover={{ y: -3, scale: 1.04 }}
      whileTap={{ scale: 0.97 }}
      transition={SPRING_SNAPPY}
      className="flex h-[124px] w-[104px] rotate-[2deg] flex-col items-center gap-[0.68px]"
    >
      <div
        className="h-[104px] w-[104px] bg-contain bg-center bg-no-repeat shadow-[0_6px_12px_#161b221A] mix-blend-multiply"
        style={{ backgroundImage: "url('/assets/hero/agent-memory.png')" }}
      />
      <span className="font-mono text-[11px] leading-[17px] whitespace-nowrap text-k-muted">
        agent-memory/
      </span>
    </motion.div>
  )
}

function LiveWindow() {
  return (
    <div className="relative h-[195px] w-[220px] rotate-[-2deg]">
      <div className={`absolute inset-0 overflow-hidden ${WINDOW}`}>
        <div
          className={`top-[0.86px] left-[0.86px] h-7 w-[218px] px-2.5 ${WINDOW_BAR}`}
        >
          <Dots gap={3.72} />
          <span className={MONO_10}>live-desktop.vnc</span>
        </div>
        <div className="absolute top-[28.67px] left-[1.83px] flex flex-col bg-k-subtle p-1">
          <div
            className="h-[157px] w-[210px] rounded-[6px] bg-cover bg-center"
            style={{
              backgroundImage: "url('/assets/hero/live-desktop.jpeg')",
            }}
          />
        </div>
      </div>
    </div>
  )
}

function NameTag() {
  return (
    <div className="relative h-[74px] w-[117px] rotate-[-3deg]">
      <span className="absolute top-[4.25px] left-0 font-mono text-xs leading-4 whitespace-nowrap text-k-muted">
        ^ ω ^
      </span>
      <div className="absolute top-[25.95px] left-[1.36px] h-12 w-[117px] overflow-hidden rounded-lg border-[0.83px] border-[var(--border-subtle)] bg-k-surface shadow-[0_1px_3px_#0000001A,0_1px_1px_#0000001A]">
        <div className="absolute top-[0.88px] left-[0.87px] flex h-4 w-[116px] flex-col items-center justify-center bg-k-crimson px-2.5 py-0.5 text-center text-[8px] leading-3 font-bold tracking-[0.8px] whitespace-nowrap text-white">
          HELLO · MY NAME IS
        </div>
        <div className="absolute top-[16.86px] left-[1.71px] flex h-[30px] w-[116px] flex-col items-center justify-center px-3 py-1 text-center font-hand text-lg leading-[23px] font-bold whitespace-nowrap text-k-ink">
          kompyutah
        </div>
      </div>
    </div>
  )
}

function SmileySticker() {
  return (
    <div className="relative h-[108px] w-[84px] rotate-[6deg]">
      <span className="absolute top-[3.52px] left-[43.08px] font-mono text-xs leading-4 whitespace-nowrap text-k-muted">
        ( -_- )
      </span>
      <div
        className="absolute top-[23.86px] left-0 h-[84px] w-[84px] bg-contain bg-center bg-no-repeat shadow-[0_6px_12px_#161b221A] mix-blend-multiply"
        style={{ backgroundImage: "url('/assets/hero/agent-smiley.png')" }}
      />
    </div>
  )
}

function ThumbCard() {
  return (
    <motion.div
      whileHover={{ y: -4, scale: 1.03 }}
      whileTap={{ scale: 0.98 }}
      transition={SPRING_SNAPPY}
      className="w-[158px] rotate-[3deg] border border-[#0000001F] bg-k-surface p-[7px] shadow-[0_10px_22px_#00000024]"
    >
      <div
        className="h-[112px] w-full rounded-[2px] bg-cover bg-center"
        style={{ backgroundImage: "url('/assets/hero/scenic-thumb.webp')" }}
      />
      <p className="mt-1.5 font-hand text-[13px] leading-normal text-k-blue">
        the view from the VM
      </p>
    </motion.div>
  )
}

function CrewBadge({ variant }: { variant: "hana" | "mio" }) {
  const isHana = variant === "hana"
  return (
    <motion.div
      whileHover={{ y: -3, scale: 1.05, rotate: isHana ? 2 : -2 }}
      whileTap={{ scale: 0.97 }}
      transition={SPRING_SNAPPY}
      className={`flex flex-col items-center gap-[5px] ${
        isHana ? "w-[86px] rotate-[4deg]" : "w-[96px] rotate-[-4deg]"
      }`}
    >
      <div
        className={`rounded-full bg-cover bg-center shadow-[0_8px_20px_#00000026] ${
          isHana
            ? "size-[86px] [outline:2px_solid_var(--k-orange)] [outline-offset:-1px]"
            : "size-[74px] [outline:2px_solid_var(--k-blue)] [outline-offset:-1px]"
        }`}
        style={{
          backgroundImage: `url('/assets/hero/${isHana ? "badge-hana" : "badge-mio"}.jpeg')`,
        }}
      />
      <div
        className={`flex items-center rounded-full px-[7px] py-[2px] font-mono text-[8px] leading-normal whitespace-nowrap shadow-[0_3px_10px_#00000014] ${
          isHana
            ? "bg-[#FF66001A] text-k-orange [outline:1px_solid_var(--k-orange)] [outline-offset:-0.5px]"
            : "bg-k-aqua-top text-k-deep-blue [outline:1px_solid_var(--k-deep-blue)] [outline-offset:-0.5px]"
        }`}
      >
        {isHana ? "#01 hana · dev ♡" : "#04 mio · support ♪"}
      </div>
    </motion.div>
  )
}

function VmWidget() {
  return (
    <motion.div
      whileHover={{ y: -3, scale: 1.04 }}
      whileTap={{ scale: 0.97 }}
      transition={SPRING_SNAPPY}
      className="w-[118px] rotate-[-2deg] overflow-hidden rounded-[4px] bg-k-terminal-bg shadow-[0_8px_18px_#00000033] [outline:1px_solid_#FFFFFF26] [outline-offset:-0.5px]"
    >
      <div className="flex h-[18px] w-full items-center justify-between bg-k-terminal-bar px-1.5">
        <span className="font-mono text-[7.5px] leading-normal text-white/60">
          vm
        </span>
        <span className="block size-[5px] animate-pulse rounded-full bg-k-success" />
      </div>
      <div className="flex w-full flex-col gap-1 px-1.5 pt-1.5 pb-[7px]">
        <span className="font-mono text-[8.5px] leading-normal text-white">
          online
        </span>
        <span className="font-mono text-[7px] leading-normal text-white/60">
          2 cpu · 1.5gb
        </span>
      </div>
    </motion.div>
  )
}

function PillSticker({
  tone,
  children,
}: {
  tone: "yellow" | "aqua" | "orange"
  children: React.ReactNode
}) {
  const tones = {
    yellow:
      "rotate-[4deg] bg-k-highlight text-[10px] text-black [outline:1px_solid_var(--k-highlight)]",
    aqua: "rotate-[-3deg] bg-k-aqua-top text-[9px] text-k-deep-blue [outline:1px_solid_var(--k-deep-blue)]",
    orange:
      "rotate-[3deg] bg-k-orange text-[9.5px] text-white [outline:1px_solid_var(--k-orange)]",
  } as const
  return (
    <motion.div
      whileHover={{ y: -3, scale: 1.06 }}
      whileTap={{ scale: 0.95 }}
      transition={SPRING_SNAPPY}
      className={`flex h-6 items-center rounded-full px-2.5 font-mono leading-normal whitespace-nowrap shadow-[0_4px_10px_#22189826] [outline-offset:-0.5px] ${tones[tone]}`}
    >
      {children}
    </motion.div>
  )
}

const AGENTS = [
  {
    icon: "claude",
    label: "Claude",
    rotate: "rotate-[-2deg]",
    bg: "var(--k-aqua-top)",
    border: "var(--k-aqua-mid)",
  },
  {
    icon: "claude-code",
    label: "Claude Code",
    rotate: "rotate-[2deg]",
    bg: "var(--k-highlight-tint)",
    border: "var(--k-highlight)",
  },
  {
    icon: "codex",
    label: "Codex",
    rotate: "rotate-[-2deg]",
    bg: "var(--k-orange-tint)",
    border: "var(--k-orange)",
  },
  {
    icon: "chatgpt",
    label: "ChatGPT",
    rotate: "rotate-[2deg]",
    bg: "var(--k-indigo-soft)",
    border: "#1D5AF0",
  },
  {
    icon: "gemini",
    label: "Gemini",
    rotate: "rotate-[-2deg]",
    bg: "var(--k-success-tint)",
    border: "var(--k-success)",
  },
  {
    icon: "cursor",
    label: "Cursor",
    rotate: "rotate-[2deg]",
    bg: "var(--k-sky-bot)",
    border: "var(--k-sky-mid)",
  },
  {
    icon: "grok",
    label: "Grok",
    rotate: "rotate-[-2deg]",
    bg: "var(--k-highlight-tint)",
    border: "#FEBC2E",
  },
  {
    icon: "copilot",
    label: "Copilot",
    rotate: "rotate-[2deg]",
    bg: "var(--k-aqua-top)",
    border: "var(--k-aqua-bot)",
  },
  {
    icon: "windsurf",
    label: "Windsurf",
    rotate: "rotate-[-2deg]",
    bg: "var(--k-orange-tint)",
    border: "var(--k-orange)",
  },
  {
    icon: "hermes",
    label: "Hermes",
    rotate: "rotate-[2deg]",
    bg: "var(--k-indigo-soft)",
    border: "var(--k-blue)",
  },
] as const

const SIDE_SPARKLES: {
  className: string
  size: number
  fill: string
  opacity?: number
}[] = [
  {
    className: "top-[18%] left-[2%] hidden md:block",
    size: 18,
    fill: "#feea3d",
  },
  {
    className: "top-[42%] left-[11%] hidden lg:block",
    size: 12,
    fill: "#ff6600",
    opacity: 0.85,
  },
  {
    className: "top-[78%] left-[23%] hidden lg:block",
    size: 14,
    fill: "#ff6600",
    opacity: 0.9,
  },
  {
    className: "top-[25%] right-[7%] hidden md:block",
    size: 16,
    fill: "#a2c7ff",
  },
  {
    className: "top-[52%] right-[9%] hidden lg:block",
    size: 11,
    fill: "#feea3d",
    opacity: 0.8,
  },
  {
    className: "top-[82%] right-[3%] hidden lg:block",
    size: 12,
    fill: "#ff6600",
    opacity: 0.85,
  },
]

export function Hero({ prompt }: { prompt: string }) {
  const heroRef = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  })
  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "14%"])
  const bgScale = useTransform(scrollYProgress, [0, 1], [1.05, 1.16])
  const contentY = useTransform(scrollYProgress, [0, 1], [0, -36])
  const contentOpacity = useTransform(
    scrollYProgress,
    [0, 0.7, 1],
    [1, 0.92, 0.15]
  )
  const { dirty, reset } = useStickers()
  const toast = useSketchToast()
  const [phase, setPhase] = useState<CopyPromptPhase>("idle")
  const [caCopied, setCaCopied] = useState(false)
  const [mcpCopied, setMcpCopied] = useState(false)

  function copyWithFeedback(
    value: string,
    setCopied: (copied: boolean) => void
  ) {
    if (!navigator.clipboard?.writeText) {
      toast("Copy manually", value)
      return
    }
    navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1800)
      })
      .catch(() => toast("Copy manually", value))
  }

  function copyPrompt() {
    void runCopyPrompt({
      prompt,
      writeText: (value) => navigator.clipboard.writeText(value),
      setPhase,
      schedule: (reset, delayMs) => window.setTimeout(reset, delayMs),
    })
  }

  return (
    <section
      ref={heroRef}
      className="relative isolate flex min-h-[100svh] w-full flex-col items-center justify-center overflow-hidden px-4 pt-10 pb-14 sm:px-6 sm:pt-12 lg:px-8 lg:pt-14 lg:pb-20"
    >
      {/* Scenic backdrop layers */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <motion.div
          className="landing-hero-photo absolute inset-0 bg-cover bg-center bg-no-repeat blur-[2px]"
          style={{
            backgroundImage: "url('/assets/hero/scenic-backdrop.webp')",
            y: bgY,
            scale: bgScale,
          }}
        />
        <div className="landing-hero-tint absolute inset-0 bg-[radial-gradient(ellipse_46%_59%_at_50%_52%,#FFFFFFD9_0%,#FFFFFF99_45%,#FFFFFF26_76%,#FFFFFF00_100%)]" />
        <div className="landing-hero-fade absolute inset-0 bg-[linear-gradient(180deg,#FFFFFF00_60%,#FFFFFFB3_80%,#FFFFFFE6_92%,#FFFFFF_100%)]" />
        <div className="landing-hero-glow absolute top-10 left-1/2 h-[470px] w-[min(980px,92vw)] -translate-x-1/2 bg-[radial-gradient(ellipse_45%_36%_at_50%_45%,#EDF4FF59_0%,#EDF4FF2E_40%,#EDF4FF00_80%)]" />
      </div>

      {/* Floating side elements */}
      {SIDE_SPARKLES.map((sparkle, index) => (
        <Floating
          key={sparkle.className}
          hidden
          className={`${sparkle.className}`}
          delay={index * 0.5}
          duration={5 + index * 0.6}
          enterDelay={0.4 + index * 0.05}
        >
          <svg
            viewBox="0 0 24 24"
            style={{
              width: sparkle.size,
              height: sparkle.size,
              opacity: sparkle.opacity,
            }}
            className="overflow-visible"
          >
            <path
              d="M12 0c.9 7.6 4.4 11.1 12 12-7.6 .9-11.1 4.4-12 12-.9-7.6-4.4-11.1-12-12 7.6-.9 11.1-4.4 12-12z"
              fill={sparkle.fill}
            />
          </svg>
        </Floating>
      ))}

      <Floating
        className="top-[9%] left-[2%] hidden w-[158px] xl:block"
        duration={7}
        enterDelay={0.5}
        interactive
      >
        <ThumbCard />
      </Floating>

      <Floating
        className="top-[55%] left-[1.2%] hidden lg:block"
        delay={1.1}
        duration={6.5}
        enterDelay={0.55}
        interactive
      >
        <CrewBadge variant="hana" />
      </Floating>

      <Floating
        className="top-[15%] right-[1.5%] hidden lg:block"
        delay={0.7}
        duration={7.5}
        enterDelay={0.6}
        interactive
      >
        <CrewBadge variant="mio" />
      </Floating>

      <Floating
        className="top-[31%] right-[2%] hidden xl:block"
        delay={1.5}
        duration={6.8}
        enterDelay={0.65}
        interactive
      >
        <VmWidget />
      </Floating>

      <Floating
        hidden
        className="top-[6%] right-[2%] hidden lg:block"
        delay={0.9}
        enterDelay={0.65}
      >
        <div className="flex h-[22px] rotate-[-2deg] items-center gap-[5px] rounded-full bg-k-success-tint px-[9px] font-mono text-[8.5px] leading-normal whitespace-nowrap text-k-success [outline:1px_solid_var(--k-success)] [outline-offset:-0.5px]">
          <span className="block size-[5px] rounded-full bg-k-success" />
          crew · 3 online
        </div>
      </Floating>

      <Floating
        className="top-[30%] left-[0.8%] hidden md:block"
        delay={0.4}
        duration={5.5}
        enterDelay={0.7}
        interactive
      >
        <PillSticker tone="yellow">o(^_^)o</PillSticker>
      </Floating>

      <Floating
        className="top-[45%] right-[2%] hidden md:block"
        delay={1.2}
        duration={6}
        enterDelay={0.75}
        interactive
      >
        <PillSticker tone="aqua">♪ lofi inside the vm</PillSticker>
      </Floating>

      <Floating
        className="top-[78%] left-[0.8%] hidden lg:block"
        delay={0.8}
        duration={6.4}
        enterDelay={0.8}
        interactive
      >
        <PillSticker tone="orange">&gt;w&lt; hello agent</PillSticker>
      </Floating>

      <Floating
        hidden
        className="top-[72%] left-[1%] hidden 2xl:block"
        delay={0.6}
        enterDelay={0.85}
      >
        <span className="block rotate-[3deg] font-mono text-xs leading-normal whitespace-nowrap text-k-blue">
          ( ˶ˆᗜˆ˵ )
        </span>
      </Floating>

      <Floating
        hidden
        className="top-[90%] right-[11%] hidden 2xl:block"
        delay={0.3}
        enterDelay={0.9}
      >
        <span className="block rotate-[4deg] font-mono text-[11px] leading-normal whitespace-nowrap text-k-blue">
          ^__^ ♪ &gt;w&lt;
        </span>
      </Floating>

      {/* Y2K chrome & pixel accents */}
      <Floating
        hidden
        className="top-[10%] left-[13%] hidden lg:block"
        delay={0.5}
        enterDelay={0.6}
      >
        <div className="flex h-[22px] rotate-[3deg] items-center gap-[5px] rounded-full bg-k-surface px-[9px] [outline:1px_solid_var(--k-orange)] [outline-offset:-0.5px] shadow-[1px_3px_4px_#22189826]">
          <span className="block size-[5px] rounded-full bg-k-orange" />
          <span className="font-mono text-[8px] leading-normal font-medium tracking-[0.6px] whitespace-nowrap text-k-deep-blue">
            EST.2026
          </span>
        </div>
      </Floating>

      <Floating
        hidden
        className="top-[6%] right-[18%] hidden lg:block"
        delay={0.9}
        enterDelay={0.7}
      >
        <div className="h-[13px] w-12 rotate-[-9deg] bg-k-highlight opacity-70 shadow-[0_2px_2px_#00000014]" />
      </Floating>

      <Floating
        hidden
        className="top-[21%] left-[13%] hidden md:block"
        delay={0.2}
        enterDelay={0.65}
      >
        <img
          src="/assets/hero/icons/chrome-sparkle-large.svg"
          alt=""
          width={30}
          height={30}
          className="drop-shadow-[1px_2px_1.5px_#2218981F]"
        />
      </Floating>

      <Floating
        hidden
        className="top-[59%] right-[14%] hidden md:block"
        delay={1}
        enterDelay={0.7}
      >
        <img
          src="/assets/hero/icons/chrome-sparkle-small.svg"
          alt=""
          width={18}
          height={18}
          className="rotate-[-12deg] drop-shadow-[1px_2px_1.5px_#2218981F]"
        />
      </Floating>

      <Floating
        hidden
        className="top-[44%] left-[7%] hidden lg:block"
        delay={0.7}
        enterDelay={0.75}
      >
        <div className="relative h-[26px] w-[68px] rotate-[14deg]">
          <span className="absolute inset-0 rounded-full border border-k-deep-blue" />
          <span className="absolute top-px left-[53px] block size-[5px] rounded-full border-[0.6px] border-k-deep-blue bg-k-highlight" />
        </div>
      </Floating>

      <Floating
        hidden
        className="top-[64%] right-[10%] hidden lg:block"
        delay={1.3}
        enterDelay={0.8}
      >
        <div className="relative h-[24px] w-[62px] rotate-[-18deg]">
          <span className="absolute inset-0 rounded-full border border-k-blue" />
          <span className="absolute top-px left-[48px] block size-[5px] rounded-full border-[0.6px] border-k-deep-blue bg-k-highlight" />
        </div>
      </Floating>

      <Floating
        hidden
        className="top-[66%] left-[13.5%] hidden lg:block"
        delay={0.3}
        enterDelay={0.85}
      >
        <div className="relative size-8 rotate-[8deg] rounded-[2px] bg-k-surface shadow-[1px_3px_4px_#22189826] [outline:1px_solid_var(--k-deep-blue)] [outline-offset:-0.5px]">
          <svg
            viewBox="0 0 18 22"
            preserveAspectRatio="none"
            className="absolute top-[5px] left-[7px] h-[22px] w-[18px] overflow-visible"
          >
            <path
              d="M0 0h4.5v4h4.5v4h4.5v4h4.5v4h-6.75v4h4.5v2h-4.5v-4h-4.5v4h-2.25v-6h-4.5z"
              fill="#0f7fff"
            />
          </svg>
        </div>
      </Floating>

      <Floating
        hidden
        className="top-[17%] right-[16.5%] hidden lg:block"
        delay={1.1}
        enterDelay={0.8}
      >
        <div className="relative size-8 rotate-[-7deg] rounded-[2px] bg-k-surface shadow-[1px_3px_4px_#22189826] [outline:1px_solid_var(--k-deep-blue)] [outline-offset:-0.5px]">
          <span className="absolute top-[5px] left-[6px] h-[22px] w-5 bg-k-deep-blue" />
          <span className="absolute top-[5px] left-[11px] h-[7px] w-2.5 bg-k-surface" />
          <span className="absolute top-[17px] left-[9px] h-2 w-3.5 bg-k-aqua-top" />
          <span className="absolute top-[19px] left-[11px] h-0.5 w-2 bg-k-deep-blue" />
        </div>
      </Floating>

      {/* Main content */}
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="show"
        style={{ y: contentY, opacity: contentOpacity }}
        className="relative z-10 mx-auto flex w-full max-w-[1104px] flex-col items-center gap-6 px-5 sm:gap-8 sm:px-6"
      >
        <div className="relative flex w-full flex-col items-center">
          <div className="relative z-0 flex w-full max-w-[640px] flex-col items-center pt-2 pb-6 text-center sm:pt-6 lg:pt-24 lg:pb-12">
            <motion.p
              variants={itemVariants}
              className="mb-4 rotate-[2deg] font-mono text-[11px] leading-normal tracking-[1.5px] text-k-orange"
            >
              ♪ (^_^) ♪ the desktop that stays up
            </motion.p>

            <motion.h1
              variants={itemVariants}
              className="text-[clamp(3rem,5vw,4.5rem)] leading-none font-semibold tracking-[-0.045em] text-k-ink"
            >
              kompyutah
            </motion.h1>

            <motion.p
              variants={itemVariants}
              className="mt-3 text-[clamp(1rem,1.25vw,1.125rem)] leading-[1.56] text-k-muted"
            >
              a persistent cloud desktop for your ai agent
            </motion.p>

            <div className="mt-7 flex w-full flex-col items-center gap-4">
              <motion.div
                variants={itemVariants}
                className="flex flex-wrap items-center justify-center gap-3"
              >
                <motion.a
                  href="/auth/sign-in?redirectTo=%2Fdesktop"
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  className="relative flex h-[42px] items-center justify-center overflow-hidden rounded-full border border-[#1a4eb8] bg-[linear-gradient(180deg,#528FFF_0%,var(--k-cobalt)_52%,#1D57CB_100%)] px-6 text-sm leading-5 font-medium whitespace-nowrap text-white shadow-[0_2px_6px_#1D57CB47] transition-shadow hover:shadow-[0_8px_18px_#1D57CB59]"
                >
                  <Shine />
                  open your desktop
                </motion.a>
                <motion.button
                  type="button"
                  onClick={copyPrompt}
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  className="flex h-[42px] items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-[linear-gradient(180deg,var(--bg-surface)_0%,var(--bg-chrome)_100%)] px-5 text-sm leading-5 font-medium whitespace-nowrap text-k-ink shadow-[0_2px_8px_#00000059] transition-shadow hover:shadow-[0_8px_18px_#00000066]"
                >
                  <CopyIcon variant="prompt" />
                  <span>{copyPromptLabel(phase)}</span>
                </motion.button>
                <motion.div
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                >
                  <Link
                    href="/docs"
                    className="flex h-[42px] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[linear-gradient(180deg,var(--bg-surface)_0%,var(--bg-chrome)_100%)] px-5 text-sm leading-5 font-medium whitespace-nowrap text-k-ink shadow-[0_2px_8px_#00000059] transition-shadow hover:shadow-[0_8px_18px_#00000066]"
                  >
                    read the docs
                  </Link>
                </motion.div>
              </motion.div>

              <motion.div
                variants={itemVariants}
                className="flex flex-wrap items-center justify-center gap-3"
              >
                <div className="flex items-center rounded-full border-[0.83px] border-[var(--border-strong)] bg-k-surface p-[0.83px] shadow-[0_2px_5px_#161b2212]">
                  <motion.button
                    type="button"
                    aria-label="Copy contract address"
                    onClick={() =>
                      copyWithFeedback(CONTRACT_ADDRESS, setCaCopied)
                    }
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    transition={SPRING_SNAPPY}
                    className="flex h-[28px] items-center gap-2 rounded-full px-3 py-1.5"
                  >
                    <span className="text-[10px] leading-[15px] font-semibold tracking-[1px] text-k-muted">
                      CA
                    </span>
                    <span className="hidden font-mono text-[11px] leading-[17px] whitespace-nowrap text-k-ink sm:inline">
                      {CONTRACT_ADDRESS}
                    </span>
                    <span className="font-mono text-[11px] leading-[17px] whitespace-nowrap text-k-ink sm:hidden">
                      0x1158…8ab4
                    </span>
                  </motion.button>
                  <motion.button
                    type="button"
                    onClick={() =>
                      copyWithFeedback(CONTRACT_ADDRESS, setCaCopied)
                    }
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.94 }}
                    transition={SPRING_SNAPPY}
                    className="flex h-[28px] items-center gap-1 border-l-[0.83px] border-[var(--border-subtle)] pr-2.5 pl-[10.83px] font-mono text-[11px] leading-[17px] text-k-muted transition-colors hover:text-k-ink"
                  >
                    <CopyIcon variant="ca" />
                    <span>{caCopied ? "Copied" : "Copy"}</span>
                  </motion.button>
                </div>
                <Link
                  href="/links"
                  className="font-mono text-[11px] leading-[17px] text-k-cobalt transition-opacity hover:opacity-75 hover:underline"
                >
                  official links
                </Link>
              </motion.div>

              <motion.p
                variants={itemVariants}
                className="font-mono text-[11px] leading-[1.63] text-k-muted"
              >
                free to try · no card needed · live vnc in the browser
              </motion.p>
            </div>

            <div className="mt-2 flex h-8 items-center justify-center">
              <AnimatePresence mode="wait" initial={false}>
                {dirty ? (
                  <motion.button
                    key="reset-stickers"
                    type="button"
                    onClick={reset}
                    initial={{ opacity: 0, y: 6, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.94 }}
                    whileHover={{ y: -1, scale: 1.04 }}
                    whileTap={{ scale: 0.95 }}
                    transition={SPRING_SNAPPY}
                    className="flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[linear-gradient(180deg,var(--bg-surface)_0%,var(--bg-chrome)_100%)] px-3 font-mono text-[11px] leading-none text-k-ink shadow-[0_2px_8px_#00000040]"
                  >
                    <RotateCcw className="size-3" aria-hidden />
                    reset stickers
                  </motion.button>
                ) : (
                  <motion.p
                    key="drag-hint"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ ...SPRING_GENTLE, delay: 0.18 }}
                    className="font-hand text-base leading-6 text-k-pen"
                  >
                    <span className="relative inline-block">
                      <span
                        aria-hidden
                        className="absolute inset-x-[-4px] bottom-[2px] h-3 rotate-[-1deg] rounded-[3px] bg-k-highlight/75"
                      />
                      <span className="relative">
                        psst, drag the windows &amp; stickers around
                      </span>
                    </span>
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Desktop stage decorations */}
          <Floating
            className="top-0 left-0 hidden w-[214px] xl:block"
            duration={6.5}
            enterDelay={0.45}
            interactive
          >
            <PolaroidCard />
          </Floating>

          <Floating
            className="top-[-4px] right-0 hidden w-[312px] xl:block"
            delay={0.9}
            duration={7}
            enterDelay={0.5}
            interactive
          >
            <McpWindow
              snippet={MCP_SNIPPET}
              copied={mcpCopied}
              onCopy={() => copyWithFeedback(MCP_SNIPPET, setMcpCopied)}
            />
          </Floating>

          <Floating
            className="top-[353px] left-[26px] hidden xl:block"
            delay={1.4}
            duration={6}
            enterDelay={0.55}
            interactive
          >
            <FolderSticker />
          </Floating>

          <Floating
            className="top-[285px] left-[880px] hidden xl:block"
            delay={0.5}
            duration={7.5}
            enterDelay={0.6}
            interactive
          >
            <LiveWindow />
          </Floating>

          <Floating
            className="top-[369px] left-[160px] hidden xl:block"
            delay={1.1}
            duration={6.8}
            enterDelay={0.65}
            interactive
          >
            <NameTag />
          </Floating>

          <Floating
            className="top-[328px] left-[784px] hidden xl:block"
            delay={1.7}
            duration={5.8}
            enterDelay={0.7}
            interactive
          >
            <SmileySticker />
          </Floating>
        </div>

        {/* Agent support chips */}
        <motion.ul
          variants={itemVariants}
          aria-label="Works with your AI agents"
          className="flex w-full flex-wrap items-center justify-center gap-2.5"
        >
          {AGENTS.map((agent, index) => (
            <motion.li
              key={agent.label}
              animate={{ y: [0, -3, 0] }}
              transition={{
                duration: 4.4 + (index % 4) * 0.55,
                delay: index * 0.14,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.95 }}
              className="list-none"
            >
              <Draggable
                className={`flex h-[34px] items-center gap-[5.35px] rounded-full border px-[10.83px] py-[6.83px] font-mono text-[11px] leading-[17px] whitespace-nowrap text-k-ink shadow-[0_1px_3px_#0000001A,0_1px_1px_#0000001A] backdrop-blur-[2px] ${agent.rotate}`}
                style={{
                  backgroundColor: agent.bg,
                  borderColor: agent.border,
                }}
              >
                <img
                  src={`/assets/hero/icons/${agent.icon}.svg`}
                  alt=""
                  width={20}
                  height={20}
                  className="size-5 shrink-0 object-contain"
                />
                {agent.label}
              </Draggable>
            </motion.li>
          ))}
        </motion.ul>

        {/* Mobile / tablet compact mascot + sticker peek */}
        <div className="flex items-center justify-center gap-4 pt-2 xl:hidden">
          <Draggable className="w-fit">
            <div className="-rotate-2">
              <OperatorIdMascot compact />
            </div>
          </Draggable>
          <Draggable className="w-fit">
            <div className="flex flex-col items-center gap-2">
              <img
                src="/art/folder-memory.jpg"
                alt="Persistent agent memory folder sticker"
                width={86}
                height={86}
                className="size-[86px] rotate-3 object-contain mix-blend-multiply"
              />
              <span className="font-mono text-[10px] text-k-muted">
                agent-memory/
              </span>
            </div>
          </Draggable>
          <Draggable className="hidden w-fit sm:block">
            <div className="flex flex-col items-center gap-2">
              <img
                src="/art/midnight-mug.jpg"
                alt="Ceramic coffee mug sticker"
                width={78}
                height={78}
                className="size-[78px] -rotate-6 object-contain mix-blend-multiply"
              />
              <span className="font-mono text-[10px] text-k-muted">
                ( -_- )
              </span>
            </div>
          </Draggable>
        </div>
      </motion.div>
    </section>
  )
}
