// Pay for Personal with real $KOMP on the Robinhood Chain fork, through the billing page.
//   bash scripts/drive.sh billing-komp
// Needs: the web app with PAYMENT_SERVICE_URL and PAYMENT_SERVICE_TOKEN, a payment service
// indexing the fork, and KOMPPAY_DIR (the komppay checkout whose verify-komppay skill runs
// the fork) so this driver can fund a fresh burner with real $KOMP and mine blocks.
import { execFileSync } from "node:child_process"
import path from "node:path"

import {
  evidenceDir,
  makeLog,
  openBilling,
  openBrowser,
  readPlanState,
  requireEnv,
  save,
  shot,
  signUp,
  userIdFor,
  viem,
} from "./lib.mjs"
import { connectWallet, newBurnerKey } from "./wallet.mjs"

const MONTHS = Number(process.env.BILLING_KOMP_MONTHS ?? 1)
const GRANT_TIMEOUT_MS = Number(process.env.BILLING_GRANT_TIMEOUT_MS ?? 240_000)

function forkScript(name, ...args) {
  const script = path.join(
    process.env.KOMPPAY_DIR,
    ".cursor/skills/verify-komppay/scripts",
    name
  )
  return execFileSync("bash", [script, ...args], { encoding: "utf8" }).trim()
}

async function rpc(url, method, params = []) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  })
  const body = await response.json()
  if (body.error) throw new Error(`${method}: ${body.error.message}`)
  return body.result
}

const { decodeEventLog, parseAbi, formatUnits } = viem()
const kompPayEvents = parseAbi([
  "event Subscribed(bytes32 indexed accountId, address indexed payer, uint8 months, uint256 amount, uint256 burned, uint256 toTreasury, uint256 newExpiry)",
])
const erc20Events = parseAbi([
  "event Transfer(address indexed from, address indexed to, uint256 value)",
])

function decodeLogs(receipt) {
  const out = []
  for (const entry of receipt.logs) {
    for (const abi of [kompPayEvents, erc20Events]) {
      try {
        const event = decodeEventLog({
          abi,
          data: entry.data,
          topics: entry.topics,
        })
        out.push({
          address: entry.address,
          event: event.eventName,
          args: Object.fromEntries(
            Object.entries(event.args).map(([k, v]) => [k, String(v)])
          ),
        })
        break
      } catch {
        // not this ABI
      }
    }
  }
  return out
}

const dir = evidenceDir("billing-komp")
const log = makeLog(dir)
const checks = []
const check = (name, ok, detail) => {
  checks.push({ name, ok: Boolean(ok), detail })
  log(
    `${ok ? "ok  " : "FAIL"} ${name}${detail ? ` ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`
  )
}

let verdict = 1
const { context, page, close } = await openBrowser(dir)
try {
  requireEnv(
    "KOMPPAY_DIR",
    "KOMPPAY_ADDRESS",
    "NEXT_PUBLIC_ROBINHOOD_RPC_URL",
    "DATABASE_URL"
  )
  const rpcUrl = process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL
  const kompPay = process.env.KOMPPAY_ADDRESS
  const token = process.env.KOMP_TOKEN

  const chainId = Number.parseInt(await rpc(rpcUrl, "eth_chainId"), 16)
  check("fork is chain 4663", chainId === 4663, String(chainId))
  const price = BigInt(
    await rpc(rpcUrl, "eth_call", [
      { to: kompPay, data: "0xa035b1fe" },
      "latest",
    ])
  )
  const total = price * BigInt(MONTHS)
  log(
    `KompPay ${kompPay} price ${formatUnits(price, 18)} KOMP per month, paying ${MONTHS} month(s)`
  )

  // A fresh burner each run. The key is a throwaway on a fork and stays out of artifacts.
  const privateKey = newBurnerKey()
  const wallet = await connectWallet(context, { privateKey, rpcUrl, log })
  const whole = (total + 10n ** 18n - 1n) / 10n ** 18n
  const fundTx = forkScript("fund.sh", wallet.address, String(whole))
  log(`funded ${wallet.address} with ${whole} real KOMP, tx ${fundTx}`)

  const email = await signUp(page, log)
  const userId = await userIdFor(email)
  await openBilling(page, log)
  const before = await readPlanState(page)
  save(dir, "plan-before.json", before)
  check(
    "billing is configured on the web app",
    before.billingConfigured,
    before.text
  )
  check("new user starts on Free", before.plan === "free", before.text)
  check("$KOMP is offered", before.kompOffered)
  await shot(page, dir, "1-billing-free")

  let quote = null
  page.on("response", async (response) => {
    if (
      response.url().endsWith("/api/billing/checkout/komp") &&
      response.request().method() === "POST"
    ) {
      quote = await response.json().catch(() => null)
    }
  })
  await page.locator("#billing-komp-months").selectOption(String(MONTHS))
  await page.getByRole("button", { name: "Pay with $KOMP" }).click()
  await page
    .getByText("Waiting for confirmations on Robinhood Chain")
    .waitFor({ timeout: 120_000 })
  await shot(page, dir, "2-komp-waiting")
  save(dir, "quote.json", quote)
  check(
    "quote is for this user and KompPay",
    quote?.contract?.toLowerCase() === kompPay.toLowerCase(),
    quote
  )

  const subscribe = wallet.sent.at(-1)
  check(
    "wallet sent approve then subscribe",
    wallet.sent.length >= 1 && subscribe?.data?.startsWith("0x"),
    wallet.sent.map((t) => t.hash)
  )
  const receipt = await rpc(rpcUrl, "eth_getTransactionReceipt", [
    subscribe.hash,
  ])
  check("subscribe receipt succeeded", receipt?.status === "0x1", {
    block: receipt && Number.parseInt(receipt.blockNumber, 16),
  })
  const decoded = decodeLogs(receipt)
  save(dir, "subscribe-receipt.json", {
    hash: subscribe.hash,
    blockNumber: receipt.blockNumber,
    blockHash: receipt.blockHash,
    logs: decoded,
  })
  const subscribed = decoded.find((entry) => entry.event === "Subscribed")
  check(
    "Subscribed event for the quoted account",
    subscribed && subscribed.args.accountId === quote?.accountId,
    subscribed?.args
  )
  check(
    "amount is price x months",
    subscribed?.args.amount === String(total),
    subscribed?.args.amount
  )
  const bps = BigInt(process.env.KOMP_BURN_BPS ?? 0)
  check(
    "burned is amount x burnBps / 10000",
    subscribed?.args.burned === String((total * bps) / 10_000n),
    subscribed?.args.burned
  )
  const treasury = (process.env.KOMP_TREASURY ?? "").toLowerCase()
  const toTreasury = decoded.find(
    (e) =>
      e.event === "Transfer" &&
      e.address.toLowerCase() === token.toLowerCase() &&
      e.args.to.toLowerCase() === treasury
  )
  const burnedTransfer = decoded.find(
    (e) =>
      e.event === "Transfer" &&
      e.address.toLowerCase() === token.toLowerCase() &&
      e.args.from.toLowerCase() === kompPay.toLowerCase() &&
      /^0x0{40}$/.test(e.args.to)
  )
  check(
    "the burn left supply (Transfer to the zero address)",
    burnedTransfer && burnedTransfer.args.value === subscribed?.args.burned,
    burnedTransfer?.args
  )
  check(
    "the rest went to the treasury",
    toTreasury && toTreasury.args.value === subscribed?.args.toTreasury,
    toTreasury?.args
  )

  // The payment service grants only past its safe head (anvil's finalized is head - 64).
  const mined = forkScript("mine.sh", "70")
  log(`mined: ${mined.split("\n").at(-1)}`)
  const deadline = Date.now() + GRANT_TIMEOUT_MS
  let after = null
  while (Date.now() < deadline) {
    after = await readPlanState(page).catch(() => null)
    if (after?.plan === "personal") break
    await page.waitForTimeout(4000)
  }
  save(dir, "plan-after.json", after)
  check(
    "plan turns Personal on the $KOMP rail",
    after?.plan === "personal" && after?.rail === "komp",
    after?.text
  )
  await page.waitForTimeout(1000)
  await shot(page, dir, "3-billing-personal")

  save(dir, "wallet.json", {
    address: wallet.address,
    sent: wallet.sent,
    methods: [...new Set(wallet.calls)],
  })
  verdict = checks.every((c) => c.ok) ? 0 : 1
  save(dir, "summary.json", {
    verdict: verdict === 0 ? "PASS" : "FAIL",
    email,
    userId,
    wallet: wallet.address,
    fundTx,
    checks,
  })
  log(`${verdict === 0 ? "PASS" : "FAIL"} billing-komp`)
} catch (error) {
  log(`FAIL billing-komp ${error.stack ?? error}`)
  await shot(page, dir, "error").catch(() => {})
  save(dir, "summary.json", { verdict: "FAIL", error: String(error), checks })
} finally {
  await close()
  console.log(`evidence: ${dir}`)
}
process.exit(verdict)
