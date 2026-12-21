// A reorg as the user sees it: pay, see Personal, roll the fork back past the payment
// (komppay's snapshot.sh and revert.sh) and mine past the old height. The page goes
// back to Free. Pay again on the new chain and the page shows Personal for one month.
// revert.sh rolls back everything on the shared fork after the snapshot.
//   bash scripts/drive.sh komp-reorg
import { execFileSync } from "node:child_process"
import path from "node:path"

import { runBillingDriver, save, shot } from "./lib.mjs"
import {
  STEP_ORDER,
  checkPayment,
  confirmPersonal,
  forkEnv,
  forkScript,
  fundAndShow,
  head,
  mine,
  monthlyPrice,
  payThroughPage,
  rpc,
  signUpAndConnect,
  stepsInOrder,
  waitForPlan,
  wholeKomp,
} from "./komp-flow.mjs"
import { waitForBalance } from "./wallet.mjs"

const FREE_TIMEOUT_MS = Number(process.env.REORG_FREE_TIMEOUT_MS ?? 240_000)

// The payment service's ledger for one reference, from its own skill (read only).
function ledger(referenceId) {
  const dir = process.env.PAYMENT_SERVICE_DIR
  if (!dir) return null
  try {
    const out = execFileSync(
      "mise",
      [
        "x",
        "--",
        "node",
        path.join(dir, ".cursor/skills/verify-payment-service/scripts/kps.mjs"),
        "ledger",
        referenceId,
      ],
      { cwd: dir, encoding: "utf8", env: { ...process.env, NODE_ENV: "" } }
    )
    return JSON.parse(out)
  } catch (error) {
    return { error: String(error.message ?? error).slice(0, 400) }
  }
}

await runBillingDriver("komp-reorg", async (run) => {
  const { page, log, dir, check, summary } = run
  const fork = forkEnv()
  const total = await monthlyPrice(fork)
  const user = await signUpAndConnect(run, 7)
  Object.assign(summary, {
    email: user.email,
    userId: user.userId,
    burner: user.burner,
    address: user.address,
  })
  await fundAndShow(page, user.address, wholeKomp(total), log)

  const snapshot = forkScript("snapshot.sh").split("\n").at(-1)
  log(`fork snapshot ${snapshot} at block ${await head(fork.rpcUrl)}`)
  const first = await payThroughPage(page, { log, dir, label: "first" })
  check(
    "first: every step label was shown, in order",
    stepsInOrder(first.steps, STEP_ORDER),
    first.steps.map((s) => s.step)
  )
  const firstChain = await checkPayment(fork, {
    ...first,
    payer: user.address,
    months: 1,
    check,
    dir,
    label: "first",
  })
  const firstPlan = await confirmPersonal(run, "first")
  const firstBlock = Number.parseInt(firstChain.receipt.blockNumber, 16)
  const firstBlockHash = firstChain.receipt.blockHash
  summary.first = {
    txHash: first.txHash,
    block: firstBlock,
    paidThrough: firstPlan.state?.paidThrough,
  }

  const oldHead = await head(fork.rpcUrl)
  const reverted = forkScript("revert.sh", snapshot)
  log(`reverted to ${snapshot}: ${reverted.split("\n").at(-1)}`)
  const backAt = await head(fork.rpcUrl)
  mine(oldHead - backAt + 5, log)
  const newHash = (
    await rpc(fork.rpcUrl, "eth_getBlockByNumber", [
      `0x${firstBlock.toString(16)}`,
      false,
    ])
  )?.hash
  const gone = await rpc(fork.rpcUrl, "eth_getTransactionReceipt", [
    first.txHash,
  ])
  check(
    "the payment's block has a new hash and its receipt is gone",
    newHash !== firstBlockHash && gone === null,
    { firstBlock, before: firstBlockHash, after: newHash }
  )

  const free = await waitForPlan(page, (s) => s.plan === "free", {
    reload: true,
    timeoutMs: FREE_TIMEOUT_MS,
  })
  save(dir, "after-reorg-plan.json", free.state)
  check(
    "after the reorg the page shows Free again",
    free.state?.plan === "free",
    { text: free.state?.text, seconds: free.seconds }
  )
  await shot(page, dir, "2-free-after-reorg")
  summary.freeAfterSeconds = free.seconds

  const wallet = await waitForBalance(
    page,
    (w) => w.balanceKomp >= Number(wholeKomp(total)) && w.payEnabled,
    { log }
  )
  check(
    "the reorg gave the burner its $KOMP back",
    wallet.balanceKomp >= Number(wholeKomp(total)),
    wallet.balanceText
  )
  const second = await payThroughPage(page, { log, dir, label: "second" })
  check(
    "second: every step label was shown, in order (the approval was rolled back too)",
    stepsInOrder(second.steps, STEP_ORDER),
    second.steps.map((s) => s.step)
  )
  const secondChain = await checkPayment(fork, {
    ...second,
    payer: user.address,
    months: 1,
    check,
    dir,
    label: "second",
  })
  // The burner's nonce went back with the revert, so the same quote can sign to the
  // very same transaction. The payment service then sees the same event return.
  summary.sameSignedTx = second.txHash === first.txHash
  log(
    `second tx ${second.txHash === first.txHash ? "is the same signed transaction as the first, now in a new block" : "differs from the first"}`
  )
  const secondPlan = await confirmPersonal(run, "second")
  check(
    "second: Personal is paid through one month, not two",
    secondPlan.state?.paidThrough === firstPlan.state?.paidThrough,
    {
      first: firstPlan.state?.paidThrough,
      second: secondPlan.state?.paidThrough,
    }
  )
  summary.second = {
    txHash: second.txHash,
    paidThrough: secondPlan.state?.paidThrough,
  }

  const rows = ledger(user.userId)
  if (rows) {
    save(dir, "ledger.json", rows)
    const payments = rows.payments ?? []
    const live = (rows.grants ?? []).filter((g) => g.revoked_at === null)
    const confirmed = payments.filter((p) => p.status === "confirmed")
    const firstKept = summary.sameSignedTx
      ? payments.length === 1
      : payments.length === 2 &&
        payments.some(
          (p) => p.status === "reorged" && p.block_hash === firstBlockHash
        )
    check(
      "the ledger has one confirmed payment, on the new chain's block",
      firstKept &&
        confirmed.length === 1 &&
        confirmed[0].block_hash === secondChain.receipt.blockHash &&
        confirmed[0].block_hash !== firstBlockHash,
      payments.map((p) => ({
        status: p.status,
        block: p.block_number,
        blockHash: p.block_hash,
      }))
    )
    check(
      "the ledger has exactly one live grant",
      live.length === 1,
      live.length
    )
  }
})
