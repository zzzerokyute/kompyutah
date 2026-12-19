// A burner that holds enough $KOMP but no ETH for gas: the state of a wallet someone
// sent only $KOMP to. The ETH balance is set with anvil_setBalance after funding.
// With no ETH at all the card says so before anything is signed and Pay stays
// disabled. With a dust balance (1 wei) the card lets the user press Pay, the wallet
// cannot send, and the card explains it in a plain sentence instead of viem's text.
// Nothing lands on chain either way.
//   bash scripts/drive.sh komp-no-gas
import { runBillingDriver, save, shot } from "./lib.mjs"
import {
  forkEnv,
  fundAndShow,
  monthlyPrice,
  nonceOf,
  payThroughPage,
  rpc,
  signUpAndConnect,
  waitForPlan,
  wholeKomp,
} from "./komp-flow.mjs"
import { waitForBalance } from "./wallet.mjs"

// NO_GAS_MESSAGE in apps/web/lib/billing/komp-wallet.ts.
const NO_GAS_ERROR =
  "This wallet needs ETH on Robinhood Chain to pay the network fee. Add some ETH to it, then try again."

await runBillingDriver("komp-no-gas", async (run) => {
  const { page, log, dir, check, summary } = run
  const fork = forkEnv()
  const total = await monthlyPrice(fork)
  const user = await signUpAndConnect(run, 5)
  Object.assign(summary, {
    email: user.email,
    userId: user.userId,
    burner: user.burner,
    address: user.address,
  })
  await fundAndShow(page, user.address, wholeKomp(total), log)
  const enough = (w) => w.balanceKomp >= Number(wholeKomp(total))

  // No ETH at all: the card knows before signing.
  await rpc(fork.rpcUrl, "anvil_setBalance", [user.address, "0x0"])
  const eth = await rpc(fork.rpcUrl, "eth_getBalance", [user.address, "latest"])
  check("the burner has no ETH for gas", BigInt(eth) === 0n, eth)
  const empty = await waitForBalance(page, (w) => enough(w) && w.noGas, {
    log,
  })
  summary.noGasAlert = empty.noGas
  check(
    'the card shows enough $KOMP and "No ETH for the network fee"',
    enough(empty) &&
      !empty.insufficient &&
      (empty.noGas ?? "").startsWith("No ETH for the network fee") &&
      empty.noGas.includes("Robinhood Chain"),
    empty
  )
  check("Pay with $KOMP is disabled", empty.payVisible && !empty.payEnabled)
  await shot(page, dir, "2-no-eth")
  let quoteRequests = 0
  page.on("request", (request) => {
    if (request.url().endsWith("/api/billing/checkout/komp")) quoteRequests += 1
  })
  const nonceAtZero = await nonceOf(fork.rpcUrl, user.address)
  await page
    .getByTestId("komp-pay")
    .click({ force: true, timeout: 5000 })
    .catch(() => {})
  await page.waitForTimeout(3000)
  check(
    "a click on the disabled button asks for no quote and sends nothing",
    quoteRequests === 0 &&
      (await nonceOf(fork.rpcUrl, user.address)) === nonceAtZero,
    { quoteRequests }
  )

  // Some ETH, too little for the fee: the wallet fails and the card explains.
  await rpc(fork.rpcUrl, "anvil_setBalance", [user.address, "0x1"])
  const dust = await waitForBalance(page, (w) => enough(w) && w.payEnabled, {
    log,
  })
  check(
    "with 1 wei of ETH the alert is gone and Pay is enabled",
    dust.payEnabled && !dust.noGas,
    dust
  )
  const nonceBefore = await nonceOf(fork.rpcUrl, user.address)
  const headBefore = await rpc(fork.rpcUrl, "eth_blockNumber")
  const paid = await payThroughPage(page, { log, dir })
  save(dir, "steps.json", paid.steps)
  summary.walletError = paid.error
  summary.steps = paid.steps
  check(
    "the card shows an error instead of a waiting panel",
    paid.error !== null && paid.txHash === null,
    paid.error
  )
  check(
    "the error tells the user to add ETH on Robinhood Chain for the fee",
    paid.error === NO_GAS_ERROR,
    paid.error
  )
  check(
    "the error is not viem's raw message",
    !/total cost|gas \* gas fee/i.test(paid.error ?? ""),
    paid.error
  )
  check(
    "the failure came at the approve step",
    paid.steps.at(-1)?.step === "approve",
    paid.steps.map((s) => s.step)
  )
  const nonceAfter = await nonceOf(fork.rpcUrl, user.address)
  check("the burner sent no transaction", nonceBefore === nonceAfter, {
    nonceBefore,
    nonceAfter,
  })
  check(
    "no block was mined by the attempt",
    (await rpc(fork.rpcUrl, "eth_blockNumber")) === headBefore
  )
  const { state } = await waitForPlan(page, () => true, {
    reload: true,
    timeoutMs: 1,
  })
  check("the plan is still Free", state?.plan === "free", state?.text)
})
