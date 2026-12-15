export const COPY_PROMPT_FEEDBACK_MS = 2000

export type CopyPromptPhase = "idle" | "copied" | "failed"

export function agentConnectPrompt(origin: string): string {
  const base = origin.replace(/\/$/, "")
  return [
    `Read ${base}/llms.txt and follow it.`,
    "Add the kompyutah MCP server at the endpoint in that file.",
    "When OAuth opens, sign in with an email code, an email link, or X, then approve consent.",
    "Call a desktop tool. The server starts or resumes the desktop.",
  ].join("\n")
}

export function copyPromptLabel(phase: CopyPromptPhase): string {
  if (phase === "copied") return "copied"
  if (phase === "failed") return "copy failed"
  return "copy prompt"
}

export async function runCopyPrompt(input: {
  prompt: string
  writeText: (value: string) => Promise<void>
  setPhase: (phase: CopyPromptPhase) => void
  schedule: (reset: () => void, delayMs: number) => void
}): Promise<CopyPromptPhase> {
  let phase: CopyPromptPhase
  try {
    await input.writeText(input.prompt)
    phase = "copied"
  } catch {
    phase = "failed"
  }
  input.setPhase(phase)
  input.schedule(() => input.setPhase("idle"), COPY_PROMPT_FEEDBACK_MS)
  return phase
}
