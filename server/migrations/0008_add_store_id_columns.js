// 0008 — Adds store_id columns to tables that were created before multi-store
// support. Columns are added via ALTER TABLE ADD COLUMN which is idempotent
// when paired with a PRAGMA check (SQLite does not support IF NOT EXISTS for
// columns). The corresponding addColumnIfMissing() calls in schema.js are
// deleted once this migration exists.

const COLUMNS_TO_ADD = [
  ['users',          'store_id', 'TEXT'],
  ['products',       'store_id', 'TEXT'],
  ['purchases',      'store_id', 'TEXT'],
  ['sales',          'store_id', 'TEXT'],
  ['stock_adjustments', 'store_id', 'TEXT'],
  ['refunds',        'store_id', 'TEXT'],
  ['reconciliations','store_id', 'TEXT'],
];

const INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_users_store_id ON users(store_id)',
  'CREATE INDEX IF NOT EXISTS idx_products_store_id ON products(store_id)',
  'CREATE INDEX IF NOT EXISTS idx_purchases_store_id ON purchases(store_id)',
  'CREATE INDEX IF NOT EXISTS idx_sales_store_id ON sales(store_id)',
  'CREATE INDEX IF NOT EXISTS idx_stock_adjustments_store_id ON stock_adjustments(store_id)',
  'CREATE INDEX IF NOT EXISTS idx_refunds_store_id ON refunds(store_id)',
];

export default {
  description: 'Add store_id columns to tables for multi-store support',

  up({ db }) {
    for (const [table, column, type] of COLUMNS_TO_ADD) {
      const cols = db.prepare(`PRAGMA table_info(${table})`).all();
      if (cols.some(c => c.name === column)) {
        console.log(`   ${table}.${column} already exists — skipping`);
        continue;
      }
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
      console.log(`   added ${table}.${column}`);
    }

    for (const sql of INDEXES) {
      db.exec(sql);
    }
    console.log('   ensured store_id indexes');
  }
};
