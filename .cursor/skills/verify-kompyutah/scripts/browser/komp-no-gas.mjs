// A burner that holds enough $KOMP but no ETH for gas. The card lets the user press
// Pay; the wallet cannot send, the card shows the error, and nothing lands on chain.
// The ETH balance is set to zero with anvil_setBalance after funding: that is the
// state of a wallet someone sent only $KOMP to.
//   bash scripts/drive.sh komp-no-gas
import { runDriver, save } from "./lib.mjs"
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

await runDriver("komp-no-gas", async (run) => {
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
  await rpc(fork.rpcUrl, "anvil_setBalance", [user.address, "0x0"])
  const eth = await rpc(fork.rpcUrl, "eth_getBalance", [user.address, "latest"])
  check("the burner has no ETH for gas", BigInt(eth) === 0n, eth)
  const wallet = await waitForBalance(
    page,
    (w) => w.balanceKomp >= Number(wholeKomp(total)),
    { log }
  )
  check(
    "the card shows enough $KOMP and Pay is enabled",
    wallet.payEnabled && !wallet.insufficient,
    wallet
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
