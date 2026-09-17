// 0003 — Creates the reconciliations table for persisting shift reconciliation
// submissions (expected vs. counted amounts per payment method).
//
// Idempotent: uses CREATE TABLE IF NOT EXISTS so re-running is safe.

export default {
  description: 'Add reconciliations table for persisted shift reconciliation records',

  up({ db }) {
    // Check if table already exists before creating
    const tables = db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='reconciliations'"
    ).all();

    if (tables.length > 0) {
      console.log('   reconciliations table already present — nothing to do');
      return;
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS reconciliations (
        id TEXT PRIMARY KEY,
        shift_date TEXT NOT NULL,
        cashier_id TEXT,
        expected_cash REAL NOT NULL DEFAULT 0,
        expected_card REAL NOT NULL DEFAULT 0,
        expected_upi REAL NOT NULL DEFAULT 0,
        counted_cash REAL NOT NULL DEFAULT 0,
        counted_card REAL NOT NULL DEFAULT 0,
        counted_upi REAL NOT NULL DEFAULT 0,
        variance_total REAL NOT NULL DEFAULT 0,
        notes TEXT,
        created_by TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (cashier_id) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
      );
      CREATE INDEX IF NOT EXISTS idx_reconciliations_shift_date ON reconciliations(shift_date);
      CREATE INDEX IF NOT EXISTS idx_reconciliations_created_by ON reconciliations(created_by);
      CREATE INDEX IF NOT EXISTS idx_reconciliations_cashier_id ON reconciliations(cashier_id);
    `);

    console.log('   created reconciliations table');
  }
};
