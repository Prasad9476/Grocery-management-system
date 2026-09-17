import db from './src/config/database.js';
import { runExpiryCheck, scanExpiringProducts } from './src/jobs/expiryJob.js';

const cat = db.prepare('SELECT id FROM categories LIMIT 1').get();
const sup = db.prepare('SELECT id FROM suppliers LIMIT 1').get();
const ins = db.prepare(`INSERT INTO products (id, name, category_id, supplier_id, price, cost_price, quantity_in_stock, unit, expiry_date, low_stock_threshold, store_id)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`);
ins.run('exp1', 'Expired Milk', cat.id, sup.id, 1, 0.5, 5, 'unit', '2000-01-01', 2);
ins.run('exp2', 'Expiring Bread', cat.id, sup.id, 1, 0.5, 8, 'unit', new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10), 2);

const log = await runExpiryCheck(null);
console.log('expired:', log.expired_count, 'expiring:', log.expiring_count);
console.log('expired items:', log.expired_items);
console.log('expiring items:', log.expiring_items);

const r = scanExpiringProducts(null);
console.log('scan length -> expired:', r.expired.length, 'expiring:', r.expiring.length);

db.prepare('DELETE FROM products WHERE id IN (?, ?)').run('exp1', 'exp2');
console.log('DONE');