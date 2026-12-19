// The wallet step of every $KOMP driver: the billing page's own connect dialog
// (RainbowKit) and the burner wallet it lists when `next dev` runs with
// NEXT_PUBLIC_KOMP_BURNER=1. The burner keeps its key in localStorage under
// burnerWallet.pk and signs in the page, so the driver only clicks.
import { viem } from "./lib.mjs"

const BURNER_STORAGE_KEY = "burnerWallet.pk"

// The well-known anvil dev mnemonic. Verification only: its accounts hold value only
// on a local fork. fork.sh warms dev accounts 3 to 9 (KOMP_BURNERS).
const ANVIL_DEV_MNEMONIC =
  "test test test test test test test test test test test junk"

// A fresh address can be funded only while the public RPC still serves the fork
// block (about 14 minutes). Leave room for the run itself.
const FRESH_MAX_AGE_S = Number(process.env.BURNER_FRESH_MAX_AGE_S ?? 600)

export function forkAgeSeconds() {
  const started = Number(process.env.FORK_STARTED_AT ?? 0)
  return started ? Math.round(Date.now() / 1000 - started) : null
}

function warmedKey(index) {
  const { mnemonicToAccount } = viem().accounts
  const { toHex } = viem()
  const account = mnemonicToAccount(ANVIL_DEV_MNEMONIC, { addressIndex: index })
  return toHex(account.getHdKey().privateKey)
}

// Which burner a run uses. BURNER_MODE=fresh lets the page make its own key (the
// default path a developer sees). BURNER_MODE=warmed preloads warmed dev account
// `warmIndex`. auto (the default) takes fresh while the fork is young enough.
export function chooseBurner(warmIndex) {
  const mode = process.env.BURNER_MODE ?? "auto"
  const age = forkAgeSeconds()
  const fresh =
    mode === "fresh" ||
    (mode === "auto" && age !== null && age < FRESH_MAX_AGE_S)
  if (fresh) return { mode: "fresh", forkAgeSeconds: age }
  return {
    mode: "warmed",
    forkAgeSeconds: age,
    devAccountIndex: warmIndex,
    privateKey: warmedKey(warmIndex),
  }
}

// Put a warmed key where the burner looks for it, before any page script runs.
// A fresh burner needs nothing: the page makes its key on first connect.
export async function preloadBurner(context, burner) {
  if (burner.mode !== "warmed") return
  await context.addInitScript(
    ([key, value]) => {
      if (!window.localStorage.getItem(key))
        window.localStorage.setItem(key, value)
    },
    [BURNER_STORAGE_KEY, burner.privateKey]
  )
}

export async function burnerKeyFromPage(page) {
  const raw = await page.evaluate(
    (key) => window.localStorage.getItem(key),
    BURNER_STORAGE_KEY
  )
  return raw ? raw.replaceAll('"', "") : null
}

function checkout(page) {
  return page.getByTestId("komp-checkout")
}

export async function readWallet(page) {
  const card = checkout(page)
  const visible = async (id) =>
    (await card.getByTestId(id).count()) > 0 &&
    (await card.getByTestId(id).isVisible())
  const text = async (id) =>
    (await visible(id)) ? (await card.getByTestId(id).innerText()).trim() : null
  const balanceText = await text("komp-wallet-balance")
  const whole = balanceText?.match(/^Balance ([\d,.]+) KOMP$/)?.[1]
  const pay = card.getByTestId("komp-pay")
  return {
    connected: await visible("komp-wallet"),
    connector: await text("komp-wallet-connector"),
    address: await text("komp-wallet-address"),
    balanceText,
    balanceKomp: whole === undefined ? null : Number(whole.replaceAll(",", "")),
    insufficient: await text("komp-insufficient"),
    noGas: await text("komp-no-gas"),
    wrongChain: await text("komp-wrong-chain"),
    total: await text("komp-total"),
    payVisible: await visible("komp-pay"),
    payEnabled: (await visible("komp-pay")) ? await pay.isEnabled() : false,
  }
}

// Returns the wallet options the dialog listed, or null when wagmi had already
// reconnected the burner and no dialog opened.
export async function connectWallet(page, { log }) {
  const card = checkout(page)
  await card.waitFor({ timeout: 60_000 })
  const connect = card.getByRole("button", { name: "Connect wallet" })
  const panel = card.getByTestId("komp-wallet")
  await Promise.race([
    connect.waitFor({ timeout: 30_000 }),
    panel.waitFor({ timeout: 30_000 }),
  ])
  let options = null
  if (await panel.isVisible()) {
    log("wallet already connected (wagmi reconnected it)")
  } else {
    await connect.click()
    const burner = page.getByTestId("rk-wallet-option-burnerWallet")
    await page
      .locator('[data-testid^="rk-wallet-option-"]')
      .first()
      .waitFor({ timeout: 30_000 })
    options = await listWalletOptions(page)
    log(`connect dialog lists ${options.join(", ")}`)
    await burner.click()
    await panel.waitFor({ timeout: 30_000 })
    await burner.waitFor({ state: "detached", timeout: 30_000 }).catch(() => {})
  }
  await card
    .getByTestId("komp-wallet-balance")
    .filter({ hasText: /^Balance / })
    .waitFor({ timeout: 30_000 })
  const wallet = await readWallet(page)
  log(
    `connected ${wallet.connector} ${wallet.address}, page shows "${wallet.balanceText}"`
  )
  return { ...wallet, options }
}

export async function listWalletOptions(page) {
  return page
    .locator('[data-testid^="rk-wallet-option-"]')
    .evaluateAll((nodes) =>
      nodes.map((node) =>
        node.getAttribute("data-testid").replace("rk-wallet-option-", "")
      )
    )
}

// Reload until the card shows a balance that satisfies `wanted`. The card reads the
// balance when it mounts, and wagmi reconnects the burner on reload.
export async function waitForBalance(
  page,
  wanted,
  { log, timeoutMs = 60_000 }
) {
  const deadline = Date.now() + timeoutMs
  let wallet = null
  while (Date.now() < deadline) {
    await page.reload()
    await checkout(page)
      .getByTestId("komp-wallet-balance")
      .filter({ hasText: /^Balance / })
      .waitFor({ timeout: 30_000 })
      .catch(() => {})
    wallet = await readWallet(page)
    if (wallet.balanceKomp !== null && wanted(wallet)) break
    await page.waitForTimeout(2000)
  }
  log(`page shows "${wallet?.balanceText}"`)
  return wallet
}
