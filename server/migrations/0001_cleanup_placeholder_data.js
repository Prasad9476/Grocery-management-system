import { isPlaceholderName } from '../src/utils/helpers.js';

// 0001 — Removes synthetic/placeholder records that leaked into the database
// during an earlier development phase. Those rows used auto-generated IDs as
// display names (prod20260904160345, cat20260904160345, sup20260904160345, ...)
// and included a test sale with a refund trail.
//
// Idempotent: on any fresh or clean database it finds nothing to delete.
// Safe: deletes are restricted to placeholder-pattern names AND, for sales,
// only sales whose *every* item references a placeholder product.

const placeholderProducts = (db) =>
  db.prepare('SELECT id, name FROM products').all()
    .filter(r => isPlaceholderName(r.name));

const affectedSales = (db, productIds) => {
  if (productIds.length === 0) return [];
  const placeholders = productIds.map(() => '?').join(',');
  return db.prepare(`
    SELECT DISTINCT si.sale_id
    FROM sale_items si
    WHERE si.product_id IN (${placeholders})
      AND NOT EXISTS (
        SELECT 1 FROM sale_items other
        WHERE other.sale_id = si.sale_id
          AND other.product_id NOT IN (${placeholders})
      )
  `).all(...productIds, ...productIds);
};

const cleanSales = (db, saleIds) => {
  for (const { sale_id } of saleIds) {
    const refunds = db.prepare('SELECT id FROM refunds WHERE sale_id = ?').all(sale_id);
    for (const { id } of refunds) {
      db.prepare('DELETE FROM refund_items WHERE refund_id = ?').run(id);
    }
    db.prepare('DELETE FROM refunds WHERE sale_id = ?').run(sale_id);
    db.prepare("DELETE FROM stock_adjustments WHERE reference_id = ? AND reference_type = 'sale'").run(sale_id);
    db.prepare('DELETE FROM sale_items WHERE sale_id = ?').run(sale_id);
    db.prepare('DELETE FROM sales WHERE id = ?').run(sale_id);
  }
};

const listPlaceholders = (db) => ({
  products: placeholderProducts(db),
  categories: db.prepare('SELECT id, name FROM categories').all().filter(r => isPlaceholderName(r.name)),
  suppliers: db.prepare('SELECT id, name FROM suppliers').all().filter(r => isPlaceholderName(r.name)),
});

export default {
  description: 'Remove synthetic placeholder products/categories/suppliers and their test sale',

  up({ db, dryRun }) {
    const prods = placeholderProducts(db);
    const productIds = prods.map(p => p.id);
    const sales = affectedSales(db, productIds);

    if (prods.length === 0 && sales.length === 0) {
      console.log('   nothing to clean — database is already free of placeholder records');
      return;
    }

    if (dryRun) {
      console.log(`   would delete ${sales.length} synthetic sale(s) and their refund/stock-adjustment trail`);
      console.log(`   would delete ${prods.length} placeholder product(s)`);
      console.log(`   would delete categories/suppliers matching placeholder patterns`);
      return;
    }

    const runCleanup = db.transaction(() => {
      cleanSales(db, sales);
      for (const p of prods) db.prepare('DELETE FROM products WHERE id = ?').run(p.id);
      for (const c of listPlaceholders(db).categories) db.prepare('DELETE FROM categories WHERE id = ?').run(c.id);
      for (const s of listPlaceholders(db).suppliers) db.prepare('DELETE FROM suppliers WHERE id = ?').run(s.id);
    });
    runCleanup.immediate();

    const after = listPlaceholders(db);
    const done = after.products.length + after.categories.length + after.suppliers.length === 0;
    console.log(done
      ? `   cleaned ${sales.length} sale(s), ${prods.length} product(s), and linked placeholder categories/suppliers`
      : '   cleanup finished with remaining placeholder rows (see --dry-run)');
  }
};