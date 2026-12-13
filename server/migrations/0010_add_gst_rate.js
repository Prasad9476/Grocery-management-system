// 0010 — Add per-product GST rate column.
//
// Adds gst_rate (REAL, default 18) to products so tax is computed per item
// instead of a flat 18% on everything. Existing products keep the 18% default.
// New products created via Product.create/Product.update accept gstRate.

export default {
  description: 'Add per-product gst_rate column to products',

  up({ db, dryRun = false }) {
    const hasCol = db.prepare(`PRAGMA table_info(products)`)
      .all().some(c => c.name === 'gst_rate');
    if (!hasCol) {
      db.exec(`ALTER TABLE products ADD COLUMN gst_rate REAL NOT NULL DEFAULT 18`);
    }
  },

  down({ db }) {
    // SQLite cannot drop a column cleanly in older versions; leaving the column
    // in place is safe and idempotent.
  }
};
