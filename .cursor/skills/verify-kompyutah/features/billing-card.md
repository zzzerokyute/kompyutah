# Pay with Card

Proves the card rail as a signed-in user sees it: a `payment.succeeded` webhook for that user reaches the real payment service, which grants Personal, and the billing page turns Personal with the Card badge. Real Postgres, the real payment service and real Chromium. The Dodo side is not real, see Unproven.

## Preconditions

- The stack is up and the app machine exported `PAYMENT_SERVICE_DIR` before `stack.sh up` (SKILL.md, "Real stack"). `stack-env.sh` takes `PAYMENT_SERVICE_URL` and `PAYMENT_SERVICE_TOKEN` from the sibling skill's `client-env.sh`.
- The payment service was launched by its `verify-payment-service` skill on this machine, so its local Standard Webhooks key is in that skill's `run/secrets.env` (`DODO_PAYMENTS_WEBHOOK_KEY`). The driver reads it from there and never prints it.
- No fork is needed.

## Command

```bash
bash .cursor/skills/verify-kompyutah/scripts/drive.sh billing-card
```

## What the driver does

1. Signs up a fresh user and opens `/settings/billing`: `Free.`, "Desktop snapshots 0 / 1".
2. Clicks "Pay with Card" and records the answer of `POST /api/billing/checkout/card`, what the card shows, and the URL after (`pay-with-card-button.json`).
3. Builds a `payment.succeeded` event with `metadata.reference_id` set to the user's id (the reference the web app uses for a personal plan) and `plan: "personal"`, signs it with the payment service's local key under the Standard Webhooks scheme, and posts it to `$PAYMENT_SERVICE_URL/webhooks/dodo` (`webhook.json`).
4. Reloads the billing page until it shows Personal. Nothing polls here, because no checkout started, so this takes up to the web's 60 s entitlement cache.

## Pass

Exit 0 and `summary.json` has `"verdict": "PASS"`:

- the service answers 200 to the signed delivery
- the Current plan card reads `Personal, paid through <date>.` with the `Card` badge, and "Desktop snapshots" reads `0 / 10`
- `GET /api/billing/summary?fresh=1` has a `personal` grant on the `dodo` rail (the page shows that rail as Card)

## What "Pay with Card" does today

With the payment service's placeholder Dodo keys (`DODO_PAYMENTS_API_KEY` unset when it launched), the click asks the web app for a checkout, the payment service cannot open one at Dodo, and the web app answers `502 {"code":"PAYMENT_SERVICE_ERROR","message":"Checkout is unavailable right now. Try again in a minute."}`. The card shows that message and the page stays on `/settings/billing`. No waiting panel appears.

## Unproven

- The "Pay with Card" button leading to a real checkout, and Dodo's own checkout and delivery. They need Dodo test keys (`DODO_PAYMENTS_API_KEY` and the product ids, exported before the payment service's `launch.sh`) and, for delivery, a public HTTPS URL. The webhook here is built and signed locally with the same scheme Dodo uses.
- The page's waiting state for a card payment. It starts only after a successful redirect to a checkout.
