// 0012 — Add soft-void columns to sales.
//
// Adds voided, voided_at, voided_by, void_reason so sales can be soft-voided
// instead of hard-deleted, preserving the audit trail.

export default {
  description: 'Add soft-void columns to sales',

  up({ db, dryRun = false }) {
    const hasCol = db.prepare(`PRAGMA table_info(sales)`)
      .all().some(c => c.name === 'voided');
    if (!hasCol) {
      db.exec(`
        ALTER TABLE sales ADD COLUMN voided INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE sales ADD COLUMN voided_at DATETIME;
        ALTER TABLE sales ADD COLUMN voided_by TEXT;
        ALTER TABLE sales ADD COLUMN void_reason TEXT;
      `);
    }
  },

  down({ db }) {
    // SQLite cannot drop columns cleanly; intentionally a no-op.
  }
};
