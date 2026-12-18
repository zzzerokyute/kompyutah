// A production build made with NEXT_PUBLIC_KOMP_BURNER=1 offers no Burner Wallet.
// Signs up on the production server at KOMPYUTAH_ORIGIN, opens billing, and lists the
// connect dialog. Run through scripts/prod-burner.sh, which builds and starts it.
import { openBilling, runDriver, save, shot, signUp } from "./lib.mjs"
import { listWalletOptions } from "./wallet.mjs"

await runDriver("burner-prod", async ({ page, log, dir, check, summary }) => {
  const email = await signUp(page, log)
  summary.email = email
  summary.origin = process.env.KOMPYUTAH_ORIGIN
  await openBilling(page, log)
  const card = page.getByTestId("komp-checkout")
  await card.waitFor({ timeout: 60_000 })
  await card.getByRole("button", { name: "Connect wallet" }).click()
  await page
    .locator('[data-testid^="rk-wallet-option-"]')
    .first()
    .waitFor({ timeout: 30_000 })
  const options = await listWalletOptions(page)
  const dialogText = await page
    .getByRole("dialog")
    .innerText()
    .catch(() => "")
  save(dir, "dialog.json", { options, dialogText })
  log(`production connect dialog lists ${options.join(", ")}`)
  await shot(page, dir, "1-prod-connect-dialog")
  check(
    "the dialog lists wallets (the $KOMP card is in the build)",
    options.length > 0,
    options
  )
  check(
    "the dialog has no Burner Wallet entry",
    !options.includes("burnerWallet"),
    options
  )
  check(
    'no "Burner Wallet" text anywhere in the dialog',
    !dialogText.includes("Burner Wallet")
  )
  const stored = await page.evaluate(() => Object.keys(window.localStorage))
  check(
    "no burner key was written to localStorage",
    !stored.includes("burnerWallet.pk"),
    stored
  )
})
