"use client"

import { motion } from "motion/react"
import { useRef, useState } from "react"

import { agentMarkPaths } from "@/components/marketing/agent-mark-paths"
import {
  DraggableArtifact,
  type Offset,
} from "@/components/marketing/draggable-artifact"
import { SPRING_BOUNCY } from "@/components/marketing/motion-primitives"

type AgentMark = {
  id: string
  label: string
  path?: string
  src?: string
}

const MARKS: readonly AgentMark[] = [
  { id: "claude", label: "Claude", path: agentMarkPaths.claude },
  { id: "claude-code", label: "Claude Code", path: agentMarkPaths.claudecode },
  { id: "codex", label: "Codex", path: agentMarkPaths.openai },
  { id: "chatgpt", label: "ChatGPT", path: agentMarkPaths.openai },
  { id: "gemini", label: "Gemini", path: agentMarkPaths.gemini },
  { id: "cursor", label: "Cursor", path: agentMarkPaths.cursor },
  { id: "grok", label: "Grok", path: agentMarkPaths.x },
  { id: "copilot", label: "Copilot", path: agentMarkPaths.copilot },
  { id: "windsurf", label: "Windsurf", path: agentMarkPaths.windsurf },
  { id: "hermes", label: "Hermes", src: "/brands/hermes-agent.svg" },
]

const rest: Offset = { x: 0, y: 0 }

export function AgentMarks() {
  const [positions, setPositions] = useState<Record<string, Offset>>({})
  const [zOrder, setZOrder] = useState<Record<string, number>>({})
  const topZRef = useRef(1)

  return (
    <ul
      aria-label="Agent apps"
      className="mt-8 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3"
    >
      {MARKS.map((mark, index) => (
        <motion.li
          key={mark.id}
          initial={{ opacity: 0, y: 12, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ ...SPRING_BOUNCY, delay: 0.25 + index * 0.035 }}
          className="list-none"
        >
          <DraggableArtifact
            id={mark.id}
            position={positions[mark.id] ?? rest}
            zIndex={zOrder[mark.id] ?? 1}
            restRotate={index % 2 === 0 ? -2 : 2}
            onMove={(id, next) =>
              setPositions((prev) => ({
                ...prev,
                [id]: next,
              }))
            }
            onBringToFront={(id) => {
              topZRef.current += 1
              const nextZ = topZRef.current
              setZOrder((prev) => ({ ...prev, [id]: nextZ }))
            }}
            className="relative"
          >
            <div className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 shadow-sm">
              {mark.src ? (
                <img
                  src={mark.src}
                  alt=""
                  width={20}
                  height={20}
                  draggable={false}
                  className="size-5 rounded-[4px] object-cover"
                />
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="size-5 text-[var(--fg-ink)]"
                >
                  <path fill="currentColor" d={mark.path} />
                </svg>
              )}
              <span className="font-mono text-[11px] text-[var(--fg-ink)]">
                {mark.label}
              </span>
            </div>
          </DraggableArtifact>
        </motion.li>
      ))}
    </ul>
  )
}
