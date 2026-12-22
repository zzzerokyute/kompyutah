---
name: verify-vault
description: Verify the Kompyutah Vault service (apps/vault on port 3012), envelope encryption, HashiCorp Vault Transit key wrapping, single-use leases, EVM wallet signing and spend limits, and exhaustive BFS formal verification models. Use before shipping Vault changes or when doctoring Vault in local, nightly, or prod stacks.
---

# Verify Vault

`apps/vault` is the internal HTTP service on port `3012` that owns `VAULT_MASTER_KEY`, envelope-encrypted Postgres storage (`vault_item`, `vault_spend_log`), single-use 15-second leases, and in-process `viem` EVM signing.

Nothing in this skill mocks `apps/vault` or Postgres. HashiCorp Vault Transit is tested live against `${VAULT_ADDR:-http://127.0.0.1:8200}` when reachable and explicitly marked `skip` otherwise. For web-layer `/settings/vault`, `/api/vault`, and `/desktop` `vault_approval` checks, use [verify-kompyutah](../verify-kompyutah/SKILL.md) and its `features/vault.md` recipe.

Do not write tokens, master keys, private keys, hostnames, or LAN addresses into this skill or into committed files. Generated evidence goes to `.cursor/skills/verify-vault/artifacts/` (gitignored).

## Env and secrets

All scripts load `.env` from the repo root when the required variables are not already exported:

- `VAULT_SERVICE_URL` (default `http://127.0.0.1:3012`)
- `VAULT_SERVICE_TOKEN` (Bearer token matching `apps/vault`)
- `DATABASE_URL` (Postgres connection string with `vault_item` and `vault_spend_log` migrated)
- `VAULT_ADDR` (optional HashiCorp Vault address, default `http://127.0.0.1:8200`)
- `VAULT_TOKEN` (optional HashiCorp Vault token, default `kompyutah-dev` only for local dev)

## Doctor

```bash
bash .cursor/skills/verify-vault/scripts/doctor.sh
```

Doctor checks:

1. `GET $VAULT_SERVICE_URL/healthz` returns `200`.
2. Unauthenticated `GET $VAULT_SERVICE_URL/v1/users/doctor-probe/items` returns `401`.
3. Authenticated `GET $VAULT_SERVICE_URL/v1/users/doctor-probe/items` returns `200`.
4. Postgres confirms `public.vault_item` and `public.vault_spend_log` exist.
5. HashiCorp Vault `GET $VAULT_ADDR/v1/sys/health` reports `ok` or `skip` if unreachable.

Exit `0` means `apps/vault` and its schema are ready to verify.

## Formal verification

```bash
bash .cursor/skills/verify-vault/scripts/formal-verify.sh
```

Runs `packages/vault/src/formal-verify.test.ts` and writes `artifacts/formal/<timestamp>/stdout.log` and `summary.json`:

- `lease_fsm`: exhaustive BFS over single-use 15-second leases (`I1` no double redeem, `I2` desktop binding, `I3` expiry enforced, `I4` valid lease always redeems).
- `approval_fsm`: exhaustive BFS over scope-bound single-use `vault_approval` transitions (`I5` never consumed unless resolved, `I6` single-use, `I7` user and scope bound).
- `wallet_spend_fsm`: exhaustive BFS over `checkWalletPolicy` 24-hour rolling spend cap and chain allowlist (`I8` allowed chain, `I9` per-tx cap, `I10` rolling 24h cap with boundary check).
- `adversarial_matrices`: login domain isolation (`https` enforcement, subdomain spoofing, userinfo, non-HTTP schemes), envelope crypto AAD/tag tampering on every field, and overlapping multi-encoding secret redaction.

## End-to-end proof

```bash
bash .cursor/skills/verify-vault/scripts/verify-vault.sh
```

Creates a temporary synthetic user row in Postgres, deletes it in `finally` (cascading all test rows), and verifies against the live `apps/vault` service:

1. Missing and wrong Bearer tokens return `401`.
2. Write-only CRUD for `env_secret`, `login`, and `wallet` (`generate` and `import` modes), secret rotation via `PATCH`, duplicate `envName` (`409 VAULT_DUPLICATE_ENV`), and Free cap `3` (`403 VAULT_LIMIT_REACHED`).
3. Direct Postgres inspection confirming plaintext secrets, passwords, and private keys do not appear in `vault_item`.
4. Single-use `env` and `login` leases: wrong `desktopId` returns `404`, replay returns `404`, and `approve` policy blocks lease issuance until `approved: true`.
5. In-process `viem` EIP-191 `signMessage` and EIP-712 `signTypedData` recovered back to `wallet.address`.
6. Transaction policy enforcement (`403 WALLET_CHAIN_NOT_ALLOWED`, `403 WALLET_MAX_TX_EXCEEDED`). Signing a transaction and its `vault_spend_log` row are not exercised here; `apps/vault/src/server.test.ts` covers them against an in-memory repository.
7. Live HashiCorp Vault Transit key wrapping round-trip via `createVaultTransitKeyProvider` when `$VAULT_ADDR` answers `200`.

Writes `artifacts/e2e/<timestamp>/summary.json` and `steps.log` with zero secrets logged.

## Unproven by this skill

- On-chain broadcast finality on Robinhood Chain mainnet (offline-signed tx proves signing and spend logging only).
- Real browser UI rendering and Next.js `/api/vault` auth cookies (covered by `verify-kompyutah/scripts/vault-e2e.sh`).
- Guest Chromium CDP login fill inside a live microsandbox VM.

## Helpers

- `bash .cursor/skills/verify-vault/scripts/doctor.sh`
- `bash .cursor/skills/verify-vault/scripts/formal-verify.sh`
- `bash .cursor/skills/verify-vault/scripts/verify-vault.sh`
