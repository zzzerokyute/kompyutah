# Vault

Proves the web-layer Vault flow through Next.js, Elysia `/api/vault`, `apps/vault` on port `3012`, and Postgres. For standalone `apps/vault` service checks, HashiCorp Vault Transit, and BFS formal verification models, see [verify-vault](../../verify-vault/SKILL.md).

## Item types and plan caps

Vault stores three write-only item types: `env_secret`, `login`, and `wallet`. Card payments and contact info are excluded from Vault. Existing Dodo subscription billing stays on `/settings/billing`.

| Limit           | Free | Personal | Team |
| --------------- | ---- | -------- | ---- |
| `maxVaultItems` | 3    | 100      | 500  |

## Preconditions

- `apps/vault` answers `200` on `GET http://127.0.0.1:3012/healthz`.
- Web app answers on `http://127.0.0.1:3000`.
- Postgres has `vault_item` and `vault_spend_log` (`pnpm db:migrate`).
- `VAULT_SERVICE_URL` and `VAULT_SERVICE_TOKEN` match between `web`, `host-agent`, and `vault`.

## Command

```bash
bash .cursor/skills/verify-kompyutah/scripts/vault-e2e.sh
```

The script checks:

1. Signed-out `GET /settings/vault` redirects to `/auth/sign-in?redirectTo=%2Fsettings%2Fvault`.
2. Signed-out `GET /api/vault` returns `401`.
3. A real signed-in session gets `200` HTML on `/settings/vault`.
4. `POST /api/vault` creates `env_secret`, `login`, and generated `wallet` items with zero plaintext returned, blocks a 4th item with `403 VAULT_LIMIT_REACHED`, rotates via `PATCH`, and deletes via `DELETE`.
5. A pending `vault_approval` row resolves cleanly through `POST /api/desktop/help/resolve` with `outcome: "done"` and writes `human.help.resolved` to `desktop_audit_log`.
6. The synthetic test user is deleted in `finally`, cascading all created rows.

Evidence is written under `.cursor/skills/verify-kompyutah/artifacts/vault/<timestamp>/summary.json`.

## MCP tools

- `vault_list`: metadata only.
- `desktop_shell({ command, vaultSecrets, approvalRequestId? })`: single-use env lease injected per command with `stdout`/`stderr` redaction.
- `vault_fill_login({ itemId, submit?, approvalRequestId? })`: domain-pinned blind CDP fill over `stdin`.
- `vault_sign_message`, `vault_sign_typed_data`, `vault_send_transaction`: signed inside `apps/vault` without exposing private keys.
