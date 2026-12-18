// What a paid user gets that a Free user does not, read from the product, then a real
// microsandbox desktop booted as that paid user. Pays for Personal with $KOMP first.
//   bash scripts/drive.sh paid-limits
import { ORIGIN, runDriver, save, shot } from "./lib.mjs"
import {
  confirmPersonal,
  forkEnv,
  fundAndShow,
  monthlyPrice,
  payThroughPage,
  signUpAndConnect,
  wholeKomp,
} from "./komp-flow.mjs"
import { driveDesktop, sessionLimitSecondsOf } from "./desktop-msb.mjs"

async function desktopLimits(page) {
  const response = await page.request.get(`${ORIGIN}/api/desktop`)
  const body = await response.json().catch(() => null)
  return {
    status: response.status(),
    plan: body?.entitlement?.limits?.id ?? null,
    limits: body?.entitlement?.limits ?? null,
  }
}

await runDriver("paid-limits", async (run) => {
  const { page, log, dir, check, summary } = run
  const fork = forkEnv()
  const user = await signUpAndConnect(run, 8)
  Object.assign(summary, {
    email: user.email,
    userId: user.userId,
    burner: user.burner,
    address: user.address,
  })
  const free = await desktopLimits(page)
  save(dir, "limits-free.json", free)

  await fundAndShow(
    page,
    user.address,
    wholeKomp(await monthlyPrice(fork)),
    log
  )
  const paid = await payThroughPage(page, { log, dir })
  check("the payment was sent", paid.txHash !== null, paid.error)
  const after = await confirmPersonal(run)
  const personal = await desktopLimits(page)
  save(dir, "limits-personal.json", personal)
  summary.limits = { free: free.limits, personal: personal.limits }

  check(
    "the billing page shows the snapshot limit going from 1 to 10",
    user.before.snapshotLimit === 1 && after.state?.snapshotLimit === 10,
    { free: user.before.snapshotLimit, personal: after.state?.snapshotLimit }
  )
  check(
    "GET /api/desktop: plan free -> personal",
    free.plan === "free" && personal.plan === "personal",
    { free: free.plan, personal: personal.plan }
  )
  check(
    "GET /api/desktop: sandboxTimeoutSeconds 1800 -> 3600",
    free.limits?.sandboxTimeoutSeconds === 1800 &&
      personal.limits?.sandboxTimeoutSeconds === 3600
  )
  check(
    "GET /api/desktop: maxSnapshots 1 -> 10",
    free.limits?.maxSnapshots === 1 && personal.limits?.maxSnapshots === 10
  )
  check(
    "GET /api/desktop: auditRetentionDays grows",
    personal.limits?.auditRetentionDays > free.limits?.auditRetentionDays,
    {
      free: free.limits?.auditRetentionDays,
      personal: personal.limits?.auditRetentionDays,
    }
  )
  log(
    `daily MCP calls: free ${free.limits?.dailyMcpCallsLimit}, personal ${personal.limits?.dailyMcpCallsLimit} (development lifts both to unlimited)`
  )

  const desktop = await driveDesktop({ page, log, dir, userId: user.userId })
  const checkpoints = await page
    .getByRole("heading", { name: "checkpoints" })
    .locator("xpath=..")
    .innerText()
    .catch(() => null)
  save(dir, "desktop-console.json", {
    checkpoints,
    row: desktop.row,
    canvas: desktop.stats,
    reloads: desktop.reloads,
  })
  check(
    "the desktop console shows the paid checkpoint limit (0/10)",
    /0\s*\/\s*10/.test(checkpoints ?? ""),
    checkpoints
  )
  check(
    "the paid user's desktop booted on microsandbox: row running and a live noVNC frame",
    desktop.live && desktop.row?.status === "running",
    { sandboxId: desktop.row?.sandbox_id, bootSeconds: desktop.bootSeconds }
  )
  check(
    "the frame painted without a reload",
    desktop.reloads.length === 0,
    desktop.reloads
  )
  const sessionSeconds = sessionLimitSecondsOf(desktop.row)
  check(
    "the paid desktop's session ends 3600 s after boot (Free: 1800)",
    sessionSeconds !== null && Math.abs(sessionSeconds - 3600) <= 60,
    {
      sessionSeconds,
      bootedAt: desktop.row?.last_active_at,
      sessionEndsAt: desktop.row?.session_ends_at,
    }
  )
  summary.sandboxId = desktop.row?.sandbox_id ?? null
  summary.bootSeconds = desktop.bootSeconds
  await shot(page, dir, "4-paid-desktop")
  log(
    `on the agent machine: bash .cursor/skills/verify-kompyutah/scripts/msb-proof.sh ${desktop.row?.sandbox_id}`
  )
})
