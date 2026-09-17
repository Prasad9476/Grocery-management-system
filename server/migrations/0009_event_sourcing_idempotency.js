// 0009 — Event-sourced stock ledger + idempotency keys + reports:anomalies.
//
// This migration is the data-evolution half of schema.js additions:
//   1. Idempotency key columns + partial unique indexes on the three
//      money-moving tables (sales, refunds, transfers). schema.js declares the
//      columns for fresh databases; this ALTERs existing ones.
//   2. Reports::anomalies permission, granted to admin + manager.
//   3. A system actor for ledger rows whose human author is unknown.
//   4. Reconciliation of any existing quantity_in_stock drift against the
//      stock_adjustments ledger (each product gets a genesis "count" row for
//      the unexplained delta, then the ledger-sync trigger keeps it synced).

import { generateId } from '../src/utils/helpers.js';

const SYSTEM_USER_ID = 'system-user';
const ANOMALY_PERMISSION = 'reports:anomalies';

export default {
  description: 'Event-sourced stock ledger sync, idempotency keys, reports:anomalies permission',

  up({ db, dryRun = false }) {
    // ── 1. System actor (must exist before any genesis/backfill ledger row) ──
    db.prepare(`
      INSERT OR IGNORE INTO users (id, username, email, password, role, store_id)
      VALUES (?, ?, ?, ?, 'staff', NULL)
    `).run(SYSTEM_USER_ID, '__system__', 'system@local.invalid', '__system__:system-user');

    // ── 2. Idempotency key columns ──────────────────────────────────────────
    for (const [table, actorCol] of [
      ['sales', 'created_by'],
      ['refunds', 'processed_by'],
      ['transfers', 'transferred_by'],
    ]) {
      const hasCol = db.prepare(`PRAGMA table_info(${table})`)
        .all().some(c => c.name === 'idempotency_key');
      if (!hasCol) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN idempotency_key TEXT`);
      }

      // Partial unique index scoped to (key, actor): NULL keys are exempt and
      // the same client key replayed by the SAME user is rejected at the DB
      // layer as a backstop even if the middleware pre-check is bypassed by a
      // race — while two different users may still use the same key
      // independently (keys are per-actor).
      db.exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_${table}_idempotency_key
        ON ${table}(idempotency_key, ${actorCol}) WHERE idempotency_key IS NOT NULL
      `);
    }

    // ── 3. Ledger-sync trigger ──────────────────────────────────────────────
    db.exec(`
      CREATE TRIGGER IF NOT EXISTS trg_stock_ledger_sync
      AFTER INSERT ON stock_adjustments
      BEGIN
        UPDATE products
        SET quantity_in_stock = COALESCE(
              (SELECT SUM(quantity_change) FROM stock_adjustments WHERE product_id = NEW.product_id),
              0
            ),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.product_id;
      END;
    `);

    // ── 4. Genesis reconciliation (existing data) ───────────────────────────
    // Any product whose live quantity differs from its ledger sum gets one
    // baseline 'count' row for the difference. Products that were created with
    // an opening balance before event-sourcing land here; transfer pairs net to
    // zero so relocation rows are never touched.
    const products = db.prepare(`
      SELECT p.id,
             p.quantity_in_stock,
             p.store_id,
             COALESCE((SELECT SUM(sa.quantity_change) FROM stock_adjustments sa WHERE sa.product_id = p.id), 0) AS ledger_sum
      FROM products p
    `).all();

    const insertGenesis = db.prepare(`
      INSERT INTO stock_adjustments
        (id, product_id, quantity_change, previous_quantity, new_quantity, reason, reference_id, reference_type, notes, adjusted_by, store_id)
      VALUES (?, ?, ?, ?, ?, 'count', NULL, 'product_create', ?, ?, ?)
    `);

    for (const p of products) {
      const delta = p.quantity_in_stock - p.ledger_sum;
      if (!delta) continue;
      insertGenesis.run(
        generateId(), p.id, delta, p.ledger_sum, p.quantity_in_stock,
        'Genesis reconciliation (event-sourcing migration)', SYSTEM_USER_ID, p.store_id
      );
    }

    // ── 5. reports:anomalies permission ─────────────────────────────────────
    db.prepare(`
      INSERT OR IGNORE INTO permissions (id, name, description, category)
      VALUES (?, ?, ?, 'reports')
    `).run(ANOMALY_PERMISSION, ANOMALY_PERMISSION, 'View anomaly detection report');

    // admin is omnipotent via the requirePermission short-circuit, but the
    // role_permissions table should still list every permission it holds.
    for (const roleId of ['admin', 'manager']) {
      db.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)')
        .run(roleId, ANOMALY_PERMISSION);
    }

    console.log('✓ Event-sourced ledger, idempotency keys, and reports:anomalies in place');
  },

  down({ db }) {
    db.exec('DROP TRIGGER IF EXISTS trg_stock_ledger_sync');
    for (const table of ['transfers', 'refunds', 'sales']) {
      db.exec(`DROP INDEX IF EXISTS idx_${table}_idempotency_key`);
    }
  },
};