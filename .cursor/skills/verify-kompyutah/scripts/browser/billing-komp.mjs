// Pay for Personal with real $KOMP on the Robinhood Chain fork, through the billing
// page and its Burner Wallet.
//   bash scripts/drive.sh billing-komp
import { runBillingDriver, save } from "./lib.mjs"
import {
  STEP_ORDER,
  checkPayment,
  confirmPersonal,
  forkEnv,
  fundAndShow,
  monthlyPrice,
  payThroughPage,
  signUpAndConnect,
  stepsInOrder,
  wholeKomp,
} from "./komp-flow.mjs"

const MONTHS = Number(process.env.BILLING_KOMP_MONTHS ?? 1)

await runBillingDriver("billing-komp", async (run) => {
  const { page, log, dir, check, summary } = run
  const fork = forkEnv()
  const total = (await monthlyPrice(fork)) * BigInt(MONTHS)
  const user = await signUpAndConnect(run, 3)
  Object.assign(summary, user, { before: undefined, wallet: undefined })
  const funded = await fundAndShow(page, user.address, wholeKomp(total), log)
  summary.fundTx = funded.tx
  check(
    "the page shows the funded balance and Pay is enabled",
    funded.wallet.balanceKomp >= Number(wholeKomp(total)) &&
      funded.wallet.payEnabled &&
      !funded.wallet.insufficient,
    funded.wallet
  )

  const paid = await payThroughPage(page, { months: MONTHS, log, dir })
  check(
    "the page sent the payment without an error",
    paid.error === null,
    paid.error
  )
  save(dir, "steps.json", paid.steps)
  check(
    "every step label was shown, in order",
    stepsInOrder(paid.steps, STEP_ORDER),
    paid.steps.map((s) => `${s.step}: ${s.label}`)
  )
  const onChain = await checkPayment(fork, {
    ...paid,
    payer: user.address,
    months: MONTHS,
    check,
    dir,
  })
  summary.txHash = paid.txHash
  summary.subscribed = onChain.subscribed?.args
  const after = await confirmPersonal(run)
  summary.planAfter = after.state?.text
})
