# Email OTP and magic link

Proves email sign-up, email sign-in, the magic-link confirm step, and MCP OAuth after either method. The app stores mail when capture is on. The driver reads that store with a bearer token and does not call Cloudflare.

## Preconditions

- Web app is listening.
- `MAIL_CAPTURE=on` and `MAIL_CAPTURE_TOKEN` are set on the app. `KOMPYUTAH_DEPLOYMENT` is not `production`.
- `KOMPYUTAH_AUTH_RATE_LIMIT=on` when `NODE_ENV` is not `production`. Production already uses the database limiter.
- Postgres is migrated, including `mail_capture` and `rateLimit`.
- `DATABASE_URL` points at that database. The driver uses it to expire one code and to mark one code as out of attempts.

## Command

From the repo root, against a local or deployed base URL:

```bash
KOMPYUTAH_ORIGIN="$KOMPYUTAH_ORIGIN" \
MAIL_CAPTURE_TOKEN="$MAIL_CAPTURE_TOKEN" \
DATABASE_URL="$DATABASE_URL" \
node .cursor/skills/verify-kompyutah/scripts/email-otp.mjs
```

The rate-limit case runs first, then the driver waits one minute so later OTP sends are inside a fresh window. Addresses use `@example.invalid`.

## Pass

Exit 0. Every case prints `PASS`:

- capture without the bearer token is 404
- four OTP sends to one address, the fourth is 429
- OTP sign-up and a later OTP sign-in return a session
- magic link GET shows Continue and does not create a session
- magic link POST verifies, and a second POST fails
- MCP dynamic client registration, logged-out authorize, email login, consent, token, and `desktop_status` for both OTP and magic link
- wrong OTP, expired OTP, and exhausted attempts are rejected
- password sign-up stays closed
- X sign-in is not closed
- an X-only user with an unverified email is rejected by OTP and by magic link, and the user, X account, and session rows stay the same
- an X user with a verified email still signs in by OTP and keeps the X account

Do not record tokens, codes, or mailbox bodies in the repo.
