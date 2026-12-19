// The desktop frame loads noVNC through the app's VNC proxy. Right after a boot the
// guest's noVNC can be a few seconds behind the row turning `running`, and the proxy
// then answers 502 JSON ("Desktop display is not reachable."). The console waits for
// the display to answer before it sets the frame, retries with backoff, and gives up
// with a visible error after a bounded wait.

export const DISPLAY_WAIT_MS = 60_000
const FIRST_RETRY_MS = 500
const MAX_RETRY_MS = 4_000

export type DisplayWait = "ready" | "unreachable" | "cancelled"

export function displayRetryDelayMs(attempt: number): number {
  return Math.min(MAX_RETRY_MS, FIRST_RETRY_MS * 2 ** Math.max(0, attempt))
}

// Only a same-origin frame (the app's VNC proxy) can be probed and read. A
// cross-origin stream (E2B) is set directly, as before.
export function displayIsProbeable(src: string, origin: string): boolean {
  try {
    return new URL(src, origin).origin === origin
  } catch {
    return false
  }
}

// What the proxy answers once noVNC is up: 200 with an HTML page.
export function displayAnswered(
  status: number,
  contentType: string | null
): boolean {
  return (
    status >= 200 &&
    status < 300 &&
    (contentType ?? "").toLowerCase().includes("text/html")
  )
}

export async function waitForDisplay(input: {
  probe: () => Promise<boolean>
  sleep: (ms: number) => Promise<void>
  now: () => number
  waitMs?: number
  cancelled?: () => boolean
}): Promise<DisplayWait> {
  const deadline = input.now() + (input.waitMs ?? DISPLAY_WAIT_MS)
  for (let attempt = 0; ; attempt += 1) {
    if (input.cancelled?.()) return "cancelled"
    let answered = false
    try {
      answered = await input.probe()
    } catch {
      answered = false
    }
    if (input.cancelled?.()) return "cancelled"
    if (answered) return "ready"
    const delay = displayRetryDelayMs(attempt)
    if (input.now() + delay >= deadline) return "unreachable"
    await input.sleep(delay)
  }
}
