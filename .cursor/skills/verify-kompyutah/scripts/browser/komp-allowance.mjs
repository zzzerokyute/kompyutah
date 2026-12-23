// A second payment where the allowance already covers the total skips the approve step.
// The first payment goes through the page (approve, then subscribe, which spends the
// allowance). Then the same burner key approves one more month outside the page, as a
// user would from their wallet, and the second payment through the page subscribes only.
//   bash scripts/drive.sh komp-allowance
import { runBillingDriver, save, viem } from "./lib.mjs"
import {
  STEP_ORDER,
  checkPayment,
  confirmPersonal,
  forkEnv,
  fundAndShow,
  mine,
  monthlyPrice,
  nonceOf,
  payThroughPage,
  rpc,
  signUpAndConnect,
  stepsInOrder,
  waitForPlan,
  wholeKomp,
} from "./komp-flow.mjs"
import { burnerKeyFromPage, waitForBalance } from "./wallet.mjs"

await runBillingDriver("komp-allowance", async (run) => {
  const { page, log, dir, check, summary } = run
  const fork = forkEnv()
  const price = await monthlyPrice(fork)
  const user = await signUpAndConnect(run, 6)
  Object.assign(summary, {
    email: user.email,
    userId: user.userId,
    burner: user.burner,
    address: user.address,
  })
  await fundAndShow(page, user.address, wholeKomp(price * 2n), log)

  const first = await payThroughPage(page, { log, dir, label: "first" })
  check(
    "first: every step label was shown, in order",
    stepsInOrder(first.steps, STEP_ORDER),
    first.steps.map((s) => s.step)
  )
  await checkPayment(fork, {
    ...first,
    payer: user.address,
    months: 1,
    check,
    dir,
    label: "first",
  })
  const firstPlan = await confirmPersonal(run, "first")

  const {
    createPublicClient,
    createWalletClient,
    defineChain,
    http,
    parseAbi,
    encodeFunctionData,
  } = viem()
  const key = await burnerKeyFromPage(page)
  const account = viem().accounts.privateKeyToAccount(key)
  check(
    "the key in burnerWallet.pk is the connected burner",
    account.address.toLowerCase() === user.address.toLowerCase()
  )
  const chain = defineChain({
    id: 4663,
    name: "Robinhood Chain fork",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [fork.rpcUrl] } },
  })
  const wallet = createWalletClient({
    account,
    chain,
    transport: http(fork.rpcUrl),
  })
  const erc20 = parseAbi([
    "function approve(address spender, uint256 amount) returns (bool)",
    "function allowance(address owner, address spender) view returns (uint256)",
  ])
  const allowanceOf = async () =>
    BigInt(
      await rpc(fork.rpcUrl, "eth_call", [
        {
          to: fork.token,
          data: encodeFunctionData({
            abi: erc20,
            functionName: "allowance",
            args: [user.address, fork.kompPay],
          }),
        },
        "latest",
      ])
    )
  check("the first subscribe spent the allowance", (await allowanceOf()) === 0n)
  const approveTx = await wallet.writeContract({
    address: fork.token,
    abi: erc20,
    functionName: "approve",
    args: [fork.kompPay, price],
  })
  // The node can answer the hash before the receipt is readable.
  const approved = await createPublicClient({
    chain,
    transport: http(fork.rpcUrl),
  }).waitForTransactionReceipt({ hash: approveTx, timeout: 30_000 })
  const allowance = await allowanceOf()
  check(
    "the wallet approved one month for KompPay outside the page",
    approved.status === "success" && allowance === price,
    { approveTx, status: approved.status, allowance: String(allowance) }
  )
  summary.outsideApproveTx = approveTx

  await waitForBalance(page, (w) => w.payEnabled, { log })
  const nonceBefore = await nonceOf(fork.rpcUrl, user.address)
  const second = await payThroughPage(page, { log, dir, label: "second" })
  save(dir, "second-steps.json", second.steps)
  check(
    "second: the page skipped approve and went quote > connect > subscribe > confirming",
    stepsInOrder(second.steps, ["quote", "connect", "subscribe", "confirming"]),
    second.steps.map((s) => `${s.step}: ${s.label}`)
  )
  const nonceAfter = await nonceOf(fork.rpcUrl, user.address)
  check(
    "second: the burner sent exactly one transaction, the subscribe",
    nonceAfter - nonceBefore === 1,
    { nonceBefore, nonceAfter }
  )
  await checkPayment(fork, {
    ...second,
    payer: user.address,
    months: 1,
    check,
    dir,
    label: "second",
  })
  check("second: the allowance is spent again", (await allowanceOf()) === 0n)
  const before = firstPlan.server.current?.endsAt
  const unconfirmedPoll = await page
    .waitForResponse((r) => r.url().includes("/api/billing/summary?fresh=1"), {
      timeout: 15_000,
    })
    .then((r) => r.json())
    .catch(() => null)
  await page.waitForTimeout(1000)
  const toastEarly = await page
    .getByText("Payment received. Your plan is active.")
    .isVisible()
  check(
    "second: a poll before the payment confirms keeps the page waiting, with no toast",
    unconfirmedPoll?.current?.endsAt === before &&
      (await page.getByTestId("billing-waiting").isVisible()) &&
      !toastEarly,
    { polledEndsAt: unconfirmedPoll?.current?.endsAt ?? null, toastEarly }
  )
  const toast = page
    .getByText("Payment received. Your plan is active.")
    .waitFor({ timeout: 240_000 })
    .then(() => true)
    .catch(() => false)
  mine(70, log)
  const { state } = await waitForPlan(
    page,
    (s) =>
      s.plan === "personal" && s.paidThrough !== firstPlan.state.paidThrough
  )
  check("second: the page raised the payment toast", await toast)
  check(
    "second: paid through moved forward by a month",
    state?.paidThrough && state.paidThrough !== firstPlan.state.paidThrough,
    {
      first: firstPlan.state.paidThrough,
      second: state?.paidThrough,
      endsAtBefore: before,
    }
  )
})
