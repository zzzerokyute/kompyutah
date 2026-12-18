# Pay with $KOMP

Proves a fresh user pays for Personal with real $KOMP from a wallet on the billing page, the payment lands on chain the way KompPay says (burn plus treasury), and the plan turns active only after the payment service sees it. Real Postgres, the real payment service, an anvil fork of Robinhood Chain (chain id 4663), the real $KOMP token `0x11582724a2ff273b156a88e349b453c6c4288ab4`, and real Chromium. The wallet is a local key, not a browser extension.

## Preconditions

- The fork, from the komppay repo's `verify-komppay` skill. Export `KOMPPAY_DIR` to that checkout. `stack-env.sh` reads its `run/fork.env` (`FORK_RPC_URL`, `KOMPPAY_ADDRESS`, `KOMP_TREASURY`, `KOMP_BURN_BPS`, ...) and the driver calls its `fund.sh` and `mine.sh`.
- The payment service, from its own `verify-payment-service` skill, indexing that fork. Export `PAYMENT_SERVICE_DIR` to that checkout and `stack-env.sh` takes `PAYMENT_SERVICE_URL` and `PAYMENT_SERVICE_TOKEN` from its `client-env.sh`. Or export both yourself.
- The web app started with that env (`stack.sh down` then `stack.sh up` on the app machine after exporting it). `NEXT_PUBLIC_ROBINHOOD_RPC_URL` defaults to `FORK_RPC_URL`.
- `stack-doctor.sh` prints `ok` for `payment service`, `fork`, `KompPay` and `$KOMP`. `STACK_REQUIRE_BILLING=1` turns a skipped billing line into a FAIL.
- The browser runs on the machine that can reach the fork's RPC.

## Command

```bash
export KOMPPAY_DIR=<komppay checkout> PAYMENT_SERVICE_DIR=<payment service checkout>
bash .cursor/skills/verify-kompyutah/scripts/drive.sh billing-komp
```

`BILLING_KOMP_MONTHS` (default 1) picks the months. `BILLING_GRANT_TIMEOUT_MS` (default 240000) bounds the wait for the plan.

## What the driver does

1. Reads `price()` from KompPay on the fork.
2. Makes a fresh burner key and calls `connectWallet` in `scripts/browser/wallet.mjs`. That is the only wallet step. Today it injects an EIP-1193 provider before any page script runs (the billing code calls `window.ethereum` for every read and write). The provider hands each request to the Node driver, which signs `eth_sendTransaction` with the burner key through viem and forwards every other method to the fork's RPC. It also announces itself over EIP-6963. When the billing page moves to RainbowKit and a built-in burner, replace this one function.
3. Funds the burner with `fund.sh <address> <price x months>`: real $KOMP moved from a real holder impersonated on the fork. Nothing is minted.
4. Signs up a fresh user, opens `/settings/billing`, and reads the plan (`Free.`).
5. Picks the months, clicks `Pay with $KOMP`, and waits for `Waiting for confirmations on Robinhood Chain`. The page itself calls the quote route, `approve` and `subscribe`.
6. Reads the subscribe receipt from the fork and decodes its logs.
7. Mines 70 blocks with `mine.sh` (the service grants past anvil's `finalized`, head minus 64), then waits for the page's own summary poll to show the plan.

## Pass

Exit 0 and `summary.json` has `"verdict": "PASS"` with every check `ok`:

- billing is configured, a new user starts on Free, and $KOMP is offered
- the quote names the fork's KompPay
- the wallet sent `approve` then `subscribe`, and the subscribe receipt has status 1
- `Subscribed` carries the quoted `accountId`, `amount` is price x months, and `burned` is amount x `KOMP_BURN_BPS` / 10000
- a $KOMP `Transfer` from KompPay to the zero address equals `burned`, and one to `KOMP_TREASURY` equals `toTreasury`
- the Current plan card reads `Personal, paid through <date>.` with the `$KOMP` badge

Evidence: `quote.json`, `subscribe-receipt.json` (hash, block, decoded logs), `wallet.json` (address, sent txs, methods the page called), `plan-before.json`, `plan-after.json`, and `1-billing-free.png`, `2-komp-waiting.png`, `3-billing-personal.png`. The burner key is not written anywhere.

## Unproven here

- A real browser extension, WalletConnect, or Coinbase Wallet. The bridge is a real key signing real transactions, but it is not a wallet product.
- Robinhood Chain itself. The fork keeps chain id 4663 and real token state at its fork block.
- Idempotent replay and reorg revocation. The payment service skill proves those.

## Gotchas

- The public Robinhood RPC keeps old state only for a short time. When `mine.sh` fails with `historical state ... is not available`, restart the fork with the komppay skill, relaunch the payment service, and restart the app machine so the web reads the new `fork.env`.
- The fork is shared. Another run's `revert.sh` can roll back a payment this driver made.
- The web ABI in `apps/web/lib/billing/komppay-abi.ts` lists `Subscribed` without `burned` and `toTreasury`. The page does not decode that event, so this run does not depend on it. The driver decodes with the contract's real signature.
