// Shared steps of the $KOMP drivers: the fork (through the komppay skill's scripts),
// paying through the billing page, and checking the payment on chain.
import { execFileSync } from "node:child_process"
import path from "node:path"

import {
  openBilling,
  readPlanState,
  requireEnv,
  save,
  serverSummary,
  shot,
  signUp,
  userIdFor,
  viem,
} from "./lib.mjs"
import {
  chooseBurner,
  connectWallet,
  preloadBurner,
  readWallet,
  waitForBalance,
} from "./wallet.mjs"

// From komppay's build output for the deployed contract.
export const SUBSCRIBED_TOPIC =
  "0x55d2a2f616096ccc05faf7238d4e02c974639bddab43bc7e72ba34b1a54fbb03"
export const STEP_ORDER = [
  "quote",
  "connect",
  "approve",
  "confirm-approval",
  "subscribe",
  "confirming",
]
const GRANT_TIMEOUT_MS = Number(process.env.BILLING_GRANT_TIMEOUT_MS ?? 240_000)
const WEI = 10n ** 18n

export function forkEnv() {
  requireEnv(
    "KOMPPAY_DIR",
    "KOMPPAY_ADDRESS",
    "KOMP_TOKEN",
    "NEXT_PUBLIC_ROBINHOOD_RPC_URL",
    "DATABASE_URL"
  )
  return {
    rpcUrl: process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL,
    kompPay: process.env.KOMPPAY_ADDRESS,
    token: process.env.KOMP_TOKEN,
    treasury: process.env.KOMP_TREASURY ?? "",
    burnBps: BigInt(process.env.KOMP_BURN_BPS ?? 0),
  }
}

function findBash4() {
  const candidates = [
    process.env.BASH_BIN,
    "/opt/homebrew/bin/bash",
    "/usr/local/bin/bash",
    "bash",
  ].filter(Boolean)
  for (const bin of candidates) {
    try {
      const major = Number(
        execFileSync(bin, ["-c", 'printf "%s" "${BASH_VERSINFO[0]}"'], {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        }).trim()
      )
      if (major >= 4) return bin
    } catch {
      continue
    }
  }
  return null
}

function findVmpalCli() {
  const bundled =
    "/Applications/VMPal.app/Contents/Helpers/VMPalMachine.app/Contents/MacOS/VMPalMachine"
  const candidates = [
    process.env.VMPAL_BIN ? { bin: process.env.VMPAL_BIN, prefix: [] } : null,
    { bin: "vmpal", prefix: [] },
    { bin: bundled, prefix: ["--cli"] },
  ].filter(Boolean)
  for (const candidate of candidates) {
    try {
      execFileSync(candidate.bin, [...candidate.prefix, "list", "--json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      })
      return candidate
    } catch {
      continue
    }
  }
  return null
}

function runInVmpalLinuxVm(komppayDir, name, args) {
  const vmpal = findVmpalCli()
  if (!vmpal) {
    throw new Error(
      `verify-komppay scripts require bash 4+ on this host or a running VMPal Linux VM`
    )
  }
  const runCli = (cliArgs) =>
    execFileSync(vmpal.bin, [...vmpal.prefix, ...cliArgs], {
      encoding: "utf8",
    }).trim()
  const { vms = [] } = JSON.parse(runCli(["list", "--json"]))
  const wanted = process.env.FORK_VM?.trim()
  const vm = vms.find(
    (item) =>
      item.guest === "linux" &&
      item.state === "running" &&
      (!wanted || item.id === wanted || item.name === wanted)
  )
  if (!vm) {
    throw new Error(
      `no running VMPal Linux VM found for ${name}; install bash 4+ or start the Linux VM running the fork`
    )
  }
  const info = JSON.parse(runCli(["info", vm.id, "--json"]))
  const hostDir = path.resolve(komppayDir)
  const share = (info.settings?.sharedFolders ?? []).find((folder) => {
    const base = path.resolve(folder.path)
    return hostDir === base || hostDir.startsWith(`${base}${path.sep}`)
  })
  if (!share) {
    throw new Error(
      `VMPal VM ${vm.name} does not share ${hostDir}; share it or install bash 4+`
    )
  }
  const rel = path.relative(path.resolve(share.path), hostDir)
  const guestDir = rel
    ? path.posix.join(share.guestPath, rel.split(path.sep).join("/"))
    : share.guestPath
  const guestScript = path.posix.join(
    guestDir,
    ".cursor/skills/verify-komppay/scripts",
    name
  )
  return runCli([
    "exec",
    vm.id,
    "--cwd",
    guestDir,
    "--",
    "bash",
    guestScript,
    ...args,
  ])
}

export function forkScript(name, ...args) {
  const komppayDir = process.env.KOMPPAY_DIR
  const bash = findBash4()
  if (bash) {
    const script = path.join(
      komppayDir,
      ".cursor/skills/verify-komppay/scripts",
      name
    )
    return execFileSync(bash, [script, ...args], {
      encoding: "utf8",
      cwd: komppayDir,
    }).trim()
  }
  return runInVmpalLinuxVm(komppayDir, name, args)
}

export async function rpc(url, method, params = []) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  })
  const body = await response.json()
  if (body.error) throw new Error(`${method}: ${body.error.message}`)
  return body.result
}

export const toNumber = (hex) => Number.parseInt(hex, 16)

export async function head(rpcUrl) {
  return toNumber(await rpc(rpcUrl, "eth_blockNumber"))
}

export async function nonceOf(rpcUrl, address) {
  return toNumber(
    await rpc(rpcUrl, "eth_getTransactionCount", [address, "latest"])
  )
}

export async function monthlyPrice({ rpcUrl, kompPay }) {
  return BigInt(
    await rpc(rpcUrl, "eth_call", [
      { to: kompPay, data: "0xa035b1fe" },
      "latest",
    ])
  )
}

export const wholeKomp = (wei) => (wei + WEI - 1n) / WEI

// Real $KOMP from a real holder, impersonated on the fork. Nothing is minted.
export function fund(address, whole, log) {
  const tx = forkScript("fund.sh", address, String(whole))
  log(`funded ${address} with ${whole} real KOMP, tx ${tx.split("\n").at(-1)}`)
  return tx.split("\n").at(-1)
}

export function mine(blocks, log) {
  const out = forkScript("mine.sh", String(blocks))
  log(`mined ${blocks}: ${out.split("\n").at(-1)}`)
  return out
}

export async function signUpAndConnect(
  { context, page, log, dir, check },
  warmIndex
) {
  const burner = chooseBurner(warmIndex)
  log(
    `burner: ${burner.mode}${burner.mode === "warmed" ? ` (anvil dev account ${burner.devAccountIndex})` : ""}, fork age ${burner.forkAgeSeconds}s`
  )
  await preloadBurner(context, burner)
  const email = await signUp(page, log)
  const userId = await userIdFor(email)
  await openBilling(page, log)
  await page
    .getByTestId("komp-checkout")
    .waitFor({ timeout: 60_000 })
    .catch(() => {})
  const before = await readPlanState(page)
  save(dir, "plan-before.json", before)
  check("billing is configured on the web app", before.billingConfigured)
  check("a new user starts on Free", before.plan === "free", before.text)
  check("the $KOMP card is offered", before.kompOffered)
  const wallet = await connectWallet(page, { log })
  check(
    "a new visitor picks the wallet: the connect dialog lists Burner Wallet",
    wallet.options?.includes("burnerWallet"),
    wallet.options ?? "the card was already connected before any click"
  )
  check(
    "the page shows the Burner Wallet connected with its address",
    wallet.connector === "Burner Wallet" &&
      /^0x[0-9a-fA-F]{40}$/.test(wallet.address ?? ""),
    { connector: wallet.connector, address: wallet.address }
  )
  await shot(page, dir, "1-connected")
  return {
    email,
    userId,
    burner: {
      mode: burner.mode,
      devAccountIndex: burner.devAccountIndex ?? null,
      forkAgeSeconds: burner.forkAgeSeconds,
    },
    address: wallet.address,
    before,
    wallet,
  }
}

export async function fundAndShow(page, address, whole, log) {
  const tx = fund(address, whole, log)
  const wallet = await waitForBalance(
    page,
    (w) => w.balanceKomp >= Number(whole),
    { log }
  )
  return { tx, wallet }
}

// A MutationObserver, because confirm-approval can last less than one poll.
async function recordSteps(page) {
  const steps = []
  if (!page.__kompSteps) {
    await page.exposeBinding("__kompStep", (_source, step) => {
      const last = page.__kompSteps.steps.at(-1)
      if (!last || last.step !== step.step) page.__kompSteps.steps.push(step)
    })
  }
  page.__kompSteps = { steps }
  await page.evaluate(() => {
    const report = () => {
      const node = document.querySelector('[data-testid="komp-pay-step"]')
      if (node)
        window.__kompStep({
          step: node.getAttribute("data-step"),
          label:
            node.querySelector("p")?.textContent?.trim() ??
            node.textContent.trim(),
          at: Date.now(),
        })
    }
    window.__kompObserver?.disconnect()
    window.__kompObserver = new MutationObserver(report)
    window.__kompObserver.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-step"],
    })
    report()
  })
  return steps
}

async function selectMonths(page, card, months) {
  const control = card.locator("#billing-komp-months")
  const tag = await control.evaluate((el) => el.tagName.toLowerCase())
  if (tag === "select") {
    await control.selectOption(String(months))
    return
  }
  await control.click()
  const optionLabel = months === 1 ? "1 month" : `${months} months`
  await page.getByRole("option", { name: optionLabel, exact: true }).click()
}

export async function payThroughPage(
  page,
  { months = 1, log, dir, label = "pay" }
) {
  const card = page.getByTestId("komp-checkout")
  await selectMonths(page, card, months)
  let quote = null
  const onResponse = async (response) => {
    if (
      response.url().endsWith("/api/billing/checkout/komp") &&
      response.request().method() === "POST"
    )
      quote = await response.json().catch(() => null)
  }
  page.on("response", onResponse)
  const steps = await recordSteps(page)
  await card.getByRole("button", { name: "Pay with $KOMP" }).click()
  const waiting = page.getByTestId("billing-waiting-tx")
  const error = card.getByTestId("komp-pay-error")
  await Promise.race([
    waiting.waitFor({ timeout: 120_000 }),
    error.waitFor({ timeout: 120_000 }),
  ])
  page.off("response", onResponse)
  if (await error.isVisible()) {
    const message = (await error.innerText()).trim()
    await shot(page, dir, `${label}-error`)
    return { quote, steps, txHash: null, error: message }
  }
  const txHash =
    (await waiting.innerText()).match(/0x[0-9a-fA-F]{64}/)?.[0] ?? null
  log(
    `${label}: steps ${steps.map((s) => s.step).join(" > ")}, page shows tx ${txHash}`
  )
  await shot(page, dir, `${label}-waiting`)
  save(dir, `${label}-quote.json`, quote)
  const pending = await page.evaluate(() =>
    window.sessionStorage.getItem("kompyutah.billing.pending")
  )
  save(dir, `${label}-pending.json`, pending ?? "null")
  return { quote, steps, txHash, error: null }
}

const { decodeEventLog, parseAbi } = viem()
const kompPayEvents = parseAbi([
  "event Subscribed(bytes32 indexed accountId, address indexed payer, uint8 months, uint256 amount, uint256 burned, uint256 toTreasury, uint256 newExpiry)",
])
const erc20Events = parseAbi([
  "event Transfer(address indexed from, address indexed to, uint256 value)",
  "event Approval(address indexed owner, address indexed spender, uint256 value)",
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
          topic0: entry.topics[0],
          event: event.eventName,
          args: Object.fromEntries(
            Object.entries(event.args).map(([k, v]) => [k, String(v)])
          ),
        })
        break
      } catch {
        continue
      }
    }
  }
  return out
}

// The subscribe the page sent, read back from the fork: status, the Subscribed event
// for the quoted account and amount, and the treasury and burn shares.
export async function checkPayment(
  fork,
  { txHash, quote, payer, months, check, dir, label = "pay" }
) {
  const { rpcUrl, kompPay, token, treasury, burnBps } = fork
  const receipt = await rpc(rpcUrl, "eth_getTransactionReceipt", [txHash])
  check(
    `${label}: the tx hash the page shows has a successful receipt`,
    receipt?.status === "0x1",
    {
      txHash,
      block: receipt && toNumber(receipt.blockNumber),
    }
  )
  const tx = await rpc(rpcUrl, "eth_getTransactionByHash", [txHash])
  check(
    `${label}: the burner sent it to KompPay`,
    tx?.from?.toLowerCase() === payer.toLowerCase() &&
      tx?.to?.toLowerCase() === kompPay.toLowerCase(),
    { from: tx?.from, to: tx?.to }
  )
  const logs = decodeLogs(receipt)
  save(dir, `${label}-receipt.json`, {
    hash: txHash,
    blockNumber: toNumber(receipt.blockNumber),
    blockHash: receipt.blockHash,
    logs,
  })
  const subscribed = logs.find((entry) => entry.event === "Subscribed")
  const amount = BigInt(quote?.totalAmount ?? -1)
  check(
    `${label}: the quote names KompPay and ${months} month(s)`,
    quote?.contract?.toLowerCase() === kompPay.toLowerCase() &&
      quote?.months === months,
    quote
  )
  check(
    `${label}: Subscribed has topic ${SUBSCRIBED_TOPIC.slice(0, 10)}…`,
    subscribed?.topic0 === SUBSCRIBED_TOPIC,
    subscribed?.topic0
  )
  check(
    `${label}: Subscribed carries the quoted accountId`,
    subscribed?.args.accountId === quote?.accountId,
    subscribed?.args.accountId
  )
  check(
    `${label}: Subscribed amount is the quoted total`,
    subscribed?.args.amount === String(amount),
    subscribed?.args.amount
  )
  const burned = BigInt(subscribed?.args.burned ?? -1)
  const toTreasury = BigInt(subscribed?.args.toTreasury ?? -1)
  check(
    `${label}: burned + toTreasury = amount`,
    burned + toTreasury === amount,
    { burned: String(burned), toTreasury: String(toTreasury) }
  )
  check(
    `${label}: burned = amount x ${burnBps} bps`,
    burned === (amount * burnBps) / 10_000n,
    String(burned)
  )
  const transfers = logs.filter(
    (e) =>
      e.event === "Transfer" && e.address.toLowerCase() === token.toLowerCase()
  )
  const burnTransfer = transfers.find(
    (e) =>
      e.args.from.toLowerCase() === kompPay.toLowerCase() &&
      /^0x0{40}$/.test(e.args.to)
  )
  const treasuryTransfer = transfers.find(
    (e) => e.args.to.toLowerCase() === treasury.toLowerCase()
  )
  if (burned === 0n) {
    check(
      `${label}: no $KOMP Transfer to the zero address when nothing is burned`,
      burnTransfer === undefined,
      burnTransfer?.args
    )
    check(
      `${label}: the treasury gets the whole amount`,
      toTreasury === amount,
      String(toTreasury)
    )
  } else {
    check(
      `${label}: a $KOMP Transfer to the zero address equals burned`,
      burnTransfer?.args.value === String(burned),
      burnTransfer?.args
    )
  }
  check(
    `${label}: a $KOMP Transfer to the treasury equals toTreasury`,
    treasuryTransfer?.args.value === String(toTreasury),
    treasuryTransfer?.args
  )
  return { receipt, subscribed, logs }
}

export function stepsInOrder(steps, expected) {
  return (
    JSON.stringify(steps.map((s) => s.step)) === JSON.stringify(expected) &&
    steps.every((s) => typeof s.label === "string" && s.label.length > 0)
  )
}

// Wait for the plan the page shows. While the page waits for a payment it polls the
// server itself; otherwise reload, as a user would.
export async function waitForPlan(
  page,
  wanted,
  { reload = false, timeoutMs = GRANT_TIMEOUT_MS } = {}
) {
  const deadline = Date.now() + timeoutMs
  const started = Date.now()
  let state = null
  for (;;) {
    if (reload) await page.reload()
    state = await readPlanState(page).catch(() => null)
    if ((state && wanted(state)) || Date.now() > deadline) break
    await page.waitForTimeout(reload ? 5000 : 3000)
  }
  return { state, seconds: Math.round((Date.now() - started) / 1000) }
}

// Mine past the payment service's safe head (anvil's finalized is head - 64) and wait
// for the page to show Personal with the $KOMP badge, and the toast the page raises.
export async function confirmPersonal(
  { page, log, dir, check },
  label = "pay"
) {
  const toast = page
    .getByText("Payment received. Your plan is active.")
    .waitFor({ timeout: GRANT_TIMEOUT_MS })
    .then(() => true)
    .catch(() => false)
  mine(70, log)
  const { state, seconds } = await waitForPlan(
    page,
    (s) => s.plan === "personal"
  )
  const toastSeen = await toast
  save(dir, `${label}-plan-after.json`, state)
  check(
    `${label}: the page shows Personal with the $KOMP badge`,
    state?.plan === "personal" && state?.rail === "komp",
    { text: state?.text, seconds }
  )
  check(
    `${label}: the page raised "Payment received. Your plan is active."`,
    toastSeen
  )
  const server = await serverSummary(page)
  save(dir, `${label}-server-summary.json`, server)
  check(
    `${label}: the server's billing summary has a personal grant on the komp rail`,
    server.current?.plan === "personal" && server.current?.rail === "komp",
    server.current
  )
  await page.waitForTimeout(500)
  await shot(page, dir, `${label}-personal`)
  return { state, server }
}

export { readWallet }
