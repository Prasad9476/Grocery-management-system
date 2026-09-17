import dotenv from 'dotenv';

// Sets env up front (must run before the app modules import config/database.js).
process.env.DB_PATH = `realtime_demo_${process.pid}.db`;
dotenv.config({ path: new URL('../.env', import.meta.url) });

import os from 'os';
import path from 'path';
import fs from 'fs';
import http from 'http';
import { WebSocket } from 'ws';

process.env.DB_PATH = path.join(os.tmpdir(), `realtime_demo_${process.pid}.db`);
for (const s of ['', '-shm', '-wal']) fs.existsSync(process.env.DB_PATH + s) && fs.rmSync(process.env.DB_PATH + s, { force: true });

const { default: app } = await import('../src/app.js');
const { initRealtimeHub } = await import('../src/utils/realtime.js');
const db = (await import('../src/config/database.js')).default;
const { initializeDatabase } = await import('../src/config/schema.js');
const { User } = await import('../src/models/User.js');
const { Store } = await import('../src/models/Store.js');
const { Category } = await import('../src/models/Category.js');
const { Supplier } = await import('../src/models/Supplier.js');
const { Product } = await import('../src/models/Product.js');
const { hashPassword } = await import('../src/utils/password.js');
const rbacMigration = (await import('../migrations/0007_add_rbac.js')).default;
const migration0009 = (await import('../migrations/0009_event_sourcing_idempotency.js')).default;

initializeDatabase();
rbacMigration.up({ db, dryRun: false });
migration0009.up({ db, dryRun: false });

const suffix = Date.now().toString(36);
const store = Store.create(`RT_${suffix}`, 'Realtime 1');
const category = Category.create(`RTC_${suffix}`, 'RT category');
const supplier = Supplier.create(`RTS_${suffix}`, 'rt', 'rt@x.com', '123');
const product = Product.create({
  name: 'Conflict Demo Can', barcode: `RT${suffix}`,
  categoryId: category.id, supplierId: supplier.id,
  costPrice: 4, unit: 'pcs', quantity: 5, price: 9, storeId: store.id, adjustedBy: null,
});

const cashier = User.create(`rt_${suffix}`, `rt_${suffix}@test.com`, await hashPassword('Realtime#1'), 'staff', store.id);
db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(cashier.id, 'cashier');

const server = http.createServer(app);
initRealtimeHub(server);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
console.log(`realtime demo listening on ws://localhost:${port}/ws`);

const baseUrl = `http://127.0.0.1:${port}`;
const login = await fetch(`${baseUrl}/api/users/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: cashier.email, password: 'Realtime#1' }),
});
const token = (await login.json()).data.token;
if (!token) throw new Error('login failed during demo');

const ws = new WebSocket(`ws://localhost:${port}/ws?token=${encodeURIComponent(token)}`);
const events = [];
const waiters = [];
ws.on('message', (raw) => {
  const msg = JSON.parse(raw.toString());
  events.push(msg);
  waiters.splice(0).forEach((fn) => fn());
});
await new Promise((resolve) => ws.once('open', resolve));
console.log('> dashboards connected — waiting for the first broadcast…');
await waitFor(() => events.length >= 1);

const sale = (qty, key) =>
  fetch(`${baseUrl}/api/sales`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'Idempotency-Key': key },
    body: JSON.stringify({ items: [{ productId: product.id, quantity: qty, unitPrice: 9 }], taxRate: 0.18, discountAmount: 0, paymentMethod: 'cash' }),
  });

function waitFor(pred) {
  return new Promise((resolve) => {
    if (pred()) return resolve();
    waiters.push(() => pred() && resolve());
  });
}

const transcript = [];

// Expected 400s (oversell) print a console stack via the error handler; quiet
// them so the transcript stays readable, and restore afterward.
const quietErrors = () => { const o = console.error; console.error = () => {}; return () => { console.error = o; }; };

// 1. Two POS terminals sell from the same product simultaneously.
const restoreErrors = quietErrors();
const [a, b] = await Promise.all([
  sale(4, `rt-a-${suffix}`),
  sale(4, `rt-b-${suffix}`),
]);
restoreErrors();
await waitFor(() => events.filter(e => e.type === 'stock-update').length >= 1);
const bodyA = await a.json();
const bodyB = await b.json();
transcript.push({ step: 1, label: 'POS-A sells 4 (stock had 5)', status: a.status, body: bodyA });
transcript.push({ step: 1, label: 'POS-B sells 4 at the same moment', status: b.status, body: bodyB });
await settle(250);

// 2. An oversell attempt must be rejected outright (never a negative balance).
const restore2 = quietErrors();
const c = await sale(99, `rt-c-${suffix}`);
restore2();
await settle(250);
transcript.push({ step: 2, label: 'POS-C tries to sell 99 with 1 remaining', status: c.status, body: await c.json() });

// 3. A refund restores stock; dashboards receive the push.
const winning = a.status === 201 ? { status: a.status, body: bodyA } : { status: b.status, body: bodyB };
const saleId = winning.body?.data?.id;
let refundStatus = 'skipped — both terminals lost';
if (saleId) {
  const saleItem = db.prepare('SELECT id FROM sale_items WHERE sale_id = ?').get(saleId);
  const restore3 = quietErrors();
  const refund = await fetch(`${baseUrl}/api/refunds`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'Idempotency-Key': `rt-r-${suffix}` },
    body: JSON.stringify({ saleId, items: [{ saleItemId: saleItem.id, quantity: 1 }] }),
  });
  restore3();
  await settle(250);
  refundStatus = refund.status.toString();
  transcript.push({ step: 3, label: 'Refund 1 unit', status: refund.status, body: await refund.json() });
}

await settle(200);

console.log('\n===== REALTIME CONFLICT TRANSCRIPT =====\n');
for (const t of transcript) {
  console.log(`STEP ${t.step} — ${t.label}`);
  console.log(`  HTTP ${t.status} → ${t.body?.message || t.body?.error || JSON.stringify(t.body)}`);
  console.log('');
}
console.log('live events the dashboards received:');
for (const e of events) {
  if (e.type === 'stock-update') {
    console.log(`  └ ws.msg  stock-update  ${e.productName || product.name} → qty ${e.quantityInStock}  (${e.reason || 'n/a'})`);
  } else {
    console.log(`  └ ws.msg  ${e.type}${e.storeId ? `  store ${e.storeId}` : ''}`);
  }
}

const finalStock = db.prepare('SELECT quantity_in_stock FROM products WHERE id = ?').get(product.id).quantity_in_stock;
console.log(`\nfinal ledger balance for ${product.name}: ${finalStock} (5 − 4 sold + 1 refunded = 2)`);
console.log(finalStock === 2 ? '✓ invariant holds: one sale won the race, oversell blocked, ledger reconciled' : '✗ invariant broken');

async function settle(ms) { await new Promise((r) => setTimeout(r, ms)); }

ws.close();
await settle(100);
server.close();
db.close();
await settle(50);
for (const s of ['', '-shm', '-wal']) fs.existsSync(process.env.DB_PATH + s) && fs.rmSync(process.env.DB_PATH + s, { force: true });

// The WS keep-alive keeps the event loop alive; exit explicitly now that the
// transcript, cleanup, and invariant check are complete.
process.exit(0);