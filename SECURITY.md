# Security Policy

## Supported versions

The project is developed on a single moving trunk (`main`). Only the latest
commit is supported for security fixes.

| Version | Supported |
|---------|-----------|
| main    | ✅        |
| other   | ❌        |

## Reporting a vulnerability

Do **not** open a public issue for security defects.

- Email: <security@example.invalid> (replace with the project owner's address
  before going to production)
- Or open a GitHub issue marked `security`/`confidential` if the repo supports
  private issues.

You can expect an acknowledgement within 3 business days and a triage decision
within 10. Never commit secrets, JWT private keys, or production `.env` files
to the repository.

## Authentication & authorization model

- Passwords are hashed with **bcryptjs** before storage; plaintext is never
  persisted. Login is rate-limited (`src/middleware/rateLimiter.js`): **20**
  attempts / 15 min for login, **10** / 15 min for registration.
- All API routes except health, auth, and register require a signed JWT via
  `authenticate` (`src/middleware/auth.js`).
- Every mutating route is protected by `requirePermission` against the RBAC
  role→permission matrix. The exhaustive matrix test
  (`server/tests/rbac.matrix.test.js`) proves an authorized role can reach
  every route it should and a role with no matching permission is rejected
  with `403`.
- The areas that were deliberately tightened:
  - Product search across stores → `products:read`
  - Stock-adjustment reads → `stock-adjustments:read`
  - Role permission listing → `roles:read`
  - Anomaly reports → `reports:anomalies`

## Financial-integrity controls

- **Money-moving endpoints are idempotent.** Clients send an `8–128` char
  `Idempotency-Key` header; the first request books the transaction, every
  retry with the same key (and same user) returns the original result instead
  of double-charging / double-deducting. Enforced at the middleware *and* at
  the DB layer with a per-actor unique index (race-safe), so a lost connection
  or a double-tap at the POS cannot duplicate a sale, refund, or transfer.
- **Stock is event-sourced.** `products.quantity_in_stock` is never trusted as
  write-time truth; it is recomputed by the `trg_stock_ledger_sync` trigger
  from the `stock_adjustments` ledger on every event. A refund can therefore
  never go negative, and a concurrent oversell is rejected inside the
  transaction (not via an unchecked read).
- **Anomaly detection** (`server/src/models/Anomalies.js`) flags cashiers whose
  refund rate is a ≥3σ outlier, recurring shortfalls, and unusual downward
  manual adjustments — intended for the owner, not for external users.

## Data & environment hygiene

- SQLite runs in **WAL mode** for crash consistency (see `bench/RESULTS.md`).
- `dotenv` drives configuration; never commit `.env`. The dev database
  (`server/database.db`) is generated, not tracked.
- CORS is restricted; verify the `cors()` origin allow-list in production
  (`server/src/app.js`) before exposing the API publicly.

## Deployment hardening checklist

- [ ] Set `JWT_SECRET` to a long random value (≥ 32 bytes) and rotate on staff
      change.
- [ ] Put the API behind TLS (terminate at a reverse proxy or Azure App
      Service).
- [ ] Restrict CORS origins to the actual hosted frontend.
- [ ] Back up `database.db` + the `-wal` file atomically (copy both, same
      moment).
- [ ] Review granted roles with `server/tests/rbac.matrix.test.js` before and
      after any permission change.