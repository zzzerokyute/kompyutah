// Sign up a fresh user, open billing settings, and record the plan state the page shows.
//   bash scripts/drive.sh plan
import {
  evidenceDir,
  makeLog,
  openBilling,
  openBrowser,
  readPlanState,
  save,
  shot,
  signUp,
} from "./lib.mjs"

const dir = evidenceDir("plan")
const log = makeLog(dir)
const { page, close } = await openBrowser(dir)
let verdict = 1
try {
  const email = await signUp(page, log)
  await openBilling(page, log)
  const state = await readPlanState(page)
  save(dir, "plan.json", { email, ...state })
  await shot(page, dir, "billing")
  log(`plan ${JSON.stringify(state)}`)
  verdict = state.plan === "unknown" ? 1 : 0
} catch (error) {
  log(`FAIL plan ${error.stack ?? error}`)
  await shot(page, dir, "error").catch(() => {})
} finally {
  await close()
  console.log(`evidence: ${dir}`)
}
process.exit(verdict)
