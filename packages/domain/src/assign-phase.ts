import type { DesktopPhase } from "./types"

function assignPhase(phase: DesktopPhase): DesktopPhase {
  return phase
}

// @ts-expect-error phase outside DesktopPhase is rejected
assignPhase("nope")

assignPhase("running")
assignPhase("pausing")
