# Pay with $KOMP

Proves that a fresh user pays for Personal with real $KOMP through the billing page's own wallet UI: "Connect wallet", the RainbowKit dialog, and its Burner Wallet. The payment lands on chain the way KompPay says (burn plus treasury), and the plan turns active only when the payment service has seen it. Real Postgres, the real payment service, an anvil fork of Robinhood Chain (chain id 4663), the real $KOMP token `0x11582724a2ff273b156a88e349b453c6c4288ab4`, and real Chromium. Nothing in the page is injected or stubbed.

## Preconditions

- The stack is up on both machines, started from the same checkout (SKILL.md, "Real stack"). The app machine exported `KOMPPAY_DIR` and `PAYMENT_SERVICE_DIR` before `stack.sh up`. `stack-env.sh` then sets `NEXT_PUBLIC_ROBINHOOD_RPC_URL` to the fork's `FORK_RPC_URL` and `NEXT_PUBLIC_KOMP_BURNER=1`. Both are inlined when `next dev` starts, so a change needs `stack.sh down` and `up` on the app machine.
- The fork, from the komppay repo's `verify-komppay` skill (`scripts/fork.sh`), and the payment service on it, from `verify-payment-service` (`scripts/db.sh up` on the Docker machine once, `scripts/launch.sh` on the app machine). `scripts/fresh-fork.sh` restarts both.
- `STACK_REQUIRE_BILLING=1 bash scripts/stack-doctor.sh` exits 0.

## The burner wallet and the fork's age

The public Robinhood RPC is not an archive node. About 14 minutes after the fork starts, an address the fork has never read can no longer be funded. A burner that makes its own key is such an address. So each driver picks one of two burners and writes which one to `summary.json` (`burner.mode`) and the first line of `steps.log`:

- `fresh`: the page makes the key itself when the user picks Burner Wallet, as a developer sees it. The driver reads the address from the card and funds it. Used while the fork is younger than `BURNER_FRESH_MAX_AGE_S` (600 s). Run `scripts/fresh-fork.sh` right before to get this path.
- `warmed`: the driver puts a warmed anvil dev key (accounts 3 to 9, `KOMP_BURNERS` in `fork.env`) into `localStorage` under `burnerWallet.pk` before the page loads, then clicks through the same dialog. Works for as long as the fork runs. Each case has its own account: `billing-komp` 3, `komp-short` 4, `komp-no-gas` 5, `komp-allowance` 6, `komp-reorg` 7, `paid-limits` 8.

`BURNER_MODE=fresh` or `BURNER_MODE=warmed` forces one. A forced `fresh` on an old fork fails at `fund.sh` with `historical state ... is not available`.

## Cases

All run on the app machine from the repo root: `bash .cursor/skills/verify-kompyutah/scripts/drive.sh <case>`. Each writes `artifacts/<case>/<time>/` with `steps.log`, `summary.json` (every check), screenshots, `console.txt` and `trace.zip`, and exits 0 only when every check passes.

Every $KOMP case starts the same way: sign up a fresh user through `/auth/sign-in`, open `/settings/billing`, see `Free.` and the $KOMP card, click "Connect wallet", see the dialog list `injected`, `coinbase` and `burnerWallet`, pick Burner Wallet, and read the connector name and address from the card. A new visitor is not connected before that click.

### `billing-komp`

Fund the burner with one month's price (100,000 KOMP) by `fund.sh`: real $KOMP from a real holder, impersonated on the fork. Reload until the card shows `Balance 100,000 KOMP` and Pay is enabled. Click "Pay with $KOMP".

Pass:

- The step labels appear in this order: `quote` "Getting a price quote.", `connect` "Checking your wallet.", `approve` "Approve $KOMP in your wallet.", `confirm-approval` "Waiting for the approval to confirm on Robinhood Chain.", `subscribe` "Confirm the subscription in your wallet." (`steps.json`).
- The tx hash in the waiting panel has a successful receipt on the fork, from the burner to KompPay.
- Its `Subscribed` log has topic `0x55d2a2f6…fbb03`, the quoted `accountId`, `amount` equal to the quoted total, `burned + toTreasury = amount`, `burned = amount x KOMP_BURN_BPS / 10000`, a $KOMP `Transfer` to `KOMP_TREASURY` (`toTreasury`), and a $KOMP `Transfer` to the zero address (`burned`) only when `burned` is above 0. With the default `KOMP_BURN_BPS=0` there is no transfer to the zero address and the treasury gets the whole amount (`pay-receipt.json`).
- After `mine.sh 70` (the service grants past anvil's `finalized`, head minus 64) the page raises "Payment received. Your plan is active.", the Current plan card reads `Personal, paid through <date>.` with the `$KOMP` badge, and `GET /api/billing/summary?fresh=1` has a `personal` grant on the `komp` rail.

About 17 s.

### `komp-short`

Fund the burner with 1 KOMP. Pass: the card shows `Balance 1 KOMP` and the alert "Not enough $KOMP" with "This wallet holds 1 KOMP. 1 month costs 100,000 KOMP.", "Pay with $KOMP" is disabled, and a forced click asks for no quote, shows no step and no waiting panel, and the burner's nonce stays the same.

### `komp-no-gas`

Fund the burner, then set its ETH to zero with `anvil_setBalance`: the state of a wallet someone sent only $KOMP to. The card shows enough $KOMP and Pay is enabled. Pass: after `quote > connect > approve` the card shows the wallet's error, today viem's "The total cost (gas * gas fee + value) of executing this transaction exceeds the balance of the account.", no waiting panel appears, the nonce and the head do not move, and the plan stays Free.

### `komp-allowance`

Fund two months. Pay once through the page (approve, then subscribe, which spends the allowance) and see Personal. Then the same burner key, read from `burnerWallet.pk`, approves one month for KompPay outside the page, as a user would from their wallet. Pass: the second payment through the page shows `quote > connect > subscribe` with no approve, the burner sends exactly one transaction, the receipt and split checks pass again, and "paid through" moves forward by a month (for example Jan 17 to Feb 16). Before mining, the driver waits for one `?fresh=1` poll that still carries the old plan end and checks the page is still waiting with no "Payment received" toast. That check caught a page bug: Eden parses ISO dates into `Date` objects, so the page compared plan ends by reference and toasted on the first poll of any extension.

### `komp-reorg`

Fund, take a fork snapshot (`snapshot.sh`), pay through the page, mine, and see Personal. Then `revert.sh` to the snapshot and mine past the old height. Pass:

- The payment's block has a new hash and the subscribe receipt is gone.
- Reloading, the page shows `Free.` again (about 60 s: one reconcile round of 30 s plus the web's 60 s entitlement cache).
- The burner has its $KOMP back. Paying again shows all five steps (the approval was rolled back too), the receipt checks pass, and the page shows Personal paid through one month, not two.
- The payment service's ledger (`kps.mjs ledger <userId>`, read only) has one confirmed payment on the new block hash and exactly one live grant.

The burner's nonce goes back with the revert, so the second payment signs to the very same transaction hash. The service sees the same event return in a new block and moves that payment `reorged -> confirmed` (logged as `komp payment reorged`, then `settled`). `summary.json` records `sameSignedTx`.

`revert.sh` rolls back everything on the shared fork after the snapshot. Run it when nothing else pays on the fork.

### `paid-limits`

Read the limits as Free (`GET /api/desktop` with the session, and the billing page), pay with $KOMP, read them again, then boot a desktop as the paid user. Pass: the billing page's "Desktop snapshots" goes from `0 / 1` to `0 / 10`; `GET /api/desktop` goes from plan `free` to `personal`, `sandboxTimeoutSeconds` 1800 to 3600, `maxSnapshots` 1 to 10, `auditRetentionDays` 7 to 30; the desktop boots on microsandbox (row `running`, a live noVNC frame, no reload) and its console shows `checkpoints 0/10`. Then, on the agent machine, `scripts/msb-proof.sh <sandbox id>` from `steps.log`.

Daily MCP calls are unlimited for both plans under `next dev` (`entitlementsForRuntime`), so that limit is not shown. The session limit is enforced by the scheduler, which pauses a desktop once its `session_ends_at` passes. `paid-limits` checks the session is 1800 s for Free and 3600 s for Personal; `features/desktop-msb.md` proves the pause live with a short limit.

### `burner-prod`

`bash .cursor/skills/verify-kompyutah/scripts/prod-burner.sh` builds the web app for production with `NEXT_PUBLIC_KOMP_BURNER=1` (`run/prod-build.log`), starts it on `localhost:3002` (`PROD_PORT`) with the same Postgres and payment service, signs up there, opens billing, and clicks "Connect wallet". Pass: the dialog lists wallets and has no `burnerWallet` entry and no "Burner Wallet" text, and no `burnerWallet.pk` is in `localStorage`. The script stops its server on exit. `next dev` keeps running (it builds into `.next/dev`). `apps/web/lib/billing/burner-build.test.ts` scans the same build.

## Unproven here

- A browser extension, WalletConnect (needs `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` and a phone wallet), and Coinbase Wallet. The dialog lists them; nothing here connects them.
- A wallet on the wrong chain. The burner answers `eth_chainId` from the RPC it sends to, which is the fork (4663), and the dialog has no chain picker, so it cannot be put on another chain from the page. The "Your wallet is on another network" note and the switch step are not driven.
- Robinhood Chain itself. The fork keeps chain id 4663 and real token state at its fork block.

## Gotchas

- A fork older than about 14 minutes: `warmed` still works; `fresh` does not. `mine.sh` keeps working (komppay clears the EIP-2935 history contract on the fork).
- `fresh-fork.sh` relaunches the payment service on the new fork. Payments from the old fork turn `reorged` on its next reconcile round, so earlier users drop back to Free. The web app needs no restart: the RPC URL and the KompPay address stay the same.
- The card reads the balance when it mounts. The drivers reload after funding; a user would too.
