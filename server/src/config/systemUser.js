import db from './database.js';

const SYSTEM_USER_ID = 'system-user';
const SYSTEM_USERNAME = '__system__';
const SYSTEM_EMAIL = 'system@local.invalid';

// Internal actor for stock-ledger genesis rows (initial product stock) and
// migration-time reconciliation backfills. The stock_adjustments.adjusted_by
// column is NOT NULL with a FK to users, so an immutable system identity must
// always exist before any ledger row can be written. Idempotent — safe to run
// on every boot and in migrations.
export const ensureSystemUser = () => {
  db.prepare(`
    INSERT OR IGNORE INTO users (id, username, email, password, role, store_id)
    VALUES (?, ?, ?, ?, 'staff', NULL)
  `).run(SYSTEM_USER_ID, SYSTEM_USERNAME, SYSTEM_EMAIL, `${SYSTEM_USERNAME}:${SYSTEM_USER_ID}`);
  return SYSTEM_USER_ID;
};