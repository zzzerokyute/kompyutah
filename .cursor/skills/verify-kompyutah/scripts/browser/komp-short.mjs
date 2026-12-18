// A connected burner with less $KOMP than the total sees "Not enough $KOMP", Pay is
// disabled, and nothing is sent.
//   bash scripts/drive.sh komp-short
import { runBillingDriver, shot } from "./lib.mjs"
import {
  forkEnv,
  fundAndShow,
  monthlyPrice,
  nonceOf,
  readWallet,
  signUpAndConnect,
} from "./komp-flow.mjs"

const HELD = 1n

await runBillingDriver("komp-short", async (run) => {
  const { page, log, dir, check, summary } = run
  const fork = forkEnv()
  const total = await monthlyPrice(fork)
  const user = await signUpAndConnect(run, 4)
  Object.assign(summary, {
    email: user.email,
    userId: user.userId,
    burner: user.burner,
    address: user.address,
  })
  const funded = await fundAndShow(page, user.address, HELD, log)
  const wallet = funded.wallet
  check(
    `the burner holds less than the total (${total / 10n ** 18n} KOMP)`,
    wallet.balanceKomp !== null &&
      BigInt(Math.floor(wallet.balanceKomp)) * 10n ** 18n < total,
    wallet.balanceText
  )
  check(
    'the card shows "Not enough $KOMP" with the balance and the total',
    (wallet.insufficient ?? "").startsWith("Not enough $KOMP") &&
      wallet.insufficient.includes(
        `${wallet.balanceText.replace(/^Balance | KOMP$/g, "")} KOMP`
      ),
    wallet.insufficient
  )
  check("Pay with $KOMP is disabled", wallet.payVisible && !wallet.payEnabled)
  await shot(page, dir, "2-not-enough")

  const nonceBefore = await nonceOf(fork.rpcUrl, user.address)
  let quoteRequests = 0
  page.on("request", (request) => {
    if (request.url().endsWith("/api/billing/checkout/komp")) quoteRequests += 1
  })
  await page
    .getByTestId("komp-pay")
    .click({ force: true, timeout: 5000 })
    .catch(() => {})
  await page.waitForTimeout(5000)
  const nonceAfter = await nonceOf(fork.rpcUrl, user.address)
  const after = await readWallet(page)
  check(
    "a click on the disabled button asks for no quote",
    quoteRequests === 0,
    { quoteRequests }
  )
  check("the burner sent no transaction", nonceBefore === nonceAfter, {
    nonceBefore,
    nonceAfter,
  })
  check(
    "no waiting panel and no step appeared",
    (await page.getByTestId("billing-waiting").count()) === 0 &&
      (await page.getByTestId("komp-pay-step").count()) === 0
  )
  check("the card still says Not enough $KOMP", Boolean(after.insufficient))
})
