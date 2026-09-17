#!/usr/bin/env node
// seed-demo-anomalies.mjs
//
// Generates a FRESH, self-contained demo database full of realistic 90-day
// multi-store transaction history with three deliberately planted anomaly
// patterns so the /api/reports/anomalies endpoint has something real to show
// in a live shop-owner demo.
//
//   * Does NOT touch your real dev database — it writes to its own file
//     (server/demo-database.db by default, override with DEMO_DB).
//   * Does NOT modify Anomalies.js, anomalyController.js, or any detection
//     threshold. It only generates data.
//   * Idempotent: re-running wipes and rebuilds the demo file.
//   * Reproducible: the RNG is seeded, so two runs produce identical data.
//
// Usage:
//   node scripts/seed-demo-anomalies.mjs
//   node scripts/seed-demo-anomalies.mjs --stores=5 --cashiers-per-store=3
//   DEMO_DB=some/path.db node scripts/seed-demo-anomalies.mjs
//
// DETECTOR ECONOMICS (read before changing store/cashier counts):
//   Anomalies.js flags a user when their z-score crosses ±zThreshold (default
//   3). With ONE offender among N peers, the achievable z is bounded by
//   sqrt(N - 1) no matter how extreme the offender is — their own value
//   inflates the population variance. So at z=3 the population needs at least
//   N=11 cashiers (sqrt(10)=3.16). The default config uses 5 stores x 3 staff
//   = 15 cashiers (sqrt(14)=3.74) — a defensible margin that stays inside the
//   "small chain" story. The script still accepts 2x3-style configs, but the
//   planted anomalies will NOT be flagged at z=3 for a population of ~6. That
//   is a detector property, not a data bug — run check-demo-anomalies.mjs to
//   see it demonstrated.

import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const demoDbPath = path.resolve(process.env.DEMO_DB || path.join(__dirname, '..', 'demo-database.db'));

// Must be set before any app module imports config/database.js.
process.env.DB_PATH = demoDbPath;
dotenv.config({ path: path.join(__dirname, '..', '.env'), override: false });

for (const suffix of ['', '-shm', '-wal']) {
  if (fs.existsSync(demoDbPath + suffix)) fs.rmSync(demoDbPath + suffix, { force: true });
}

const { default: db } = await import('../src/config/database.js');
const { initializeDatabase } = await import('../src/config/schema.js');
const { hashPassword } = await import('../src/utils/password.js');
const { generateId } = await import('../src/utils/helpers.js');
const rbacMigration = (await import('../migrations/0007_add_rbac.js')).default;
const migration0009 = (await import('../migrations/0009_event_sourcing_idempotency.js')).default;

// ── Seeded PRNG (mulberry32) — identical runs produce identical data ──────
const mulberry32 = (seed) => {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const rand = mulberry32(0xC0FFEE);
const uniform = (min, max) => min + rand() * (max - min);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const round2 = (n) => Math.round(n * 100) / 100;
const rint = (n) => Math.round(n);

// ── Configuration ─────────────────────────────────────────────────────────
const DAYS = 90;
const arg = (name, def) => {
  const hit = process.argv.find(a => a.startsWith(`--${name}=`));
  const raw = hit ? hit.split('=')[1] : process.env[String(name).toUpperCase()];
  return raw ? parseInt(raw, 10) : def;
};
const STORES = arg('stores', 5);
const STAFF_PER_STORE = arg('cashiers-per-store', 3);
const PASSWORD = 'demo#2026';

const STORE_AREAS = ['Andheri', 'Bandra', 'Juhu', 'Powai', 'Vile Parle', 'Dadar', 'Khar', 'Malad', 'Ghatkopar', 'Lower Parel'];
const CASHIER_NAMES = ['arun', 'meera', 'rajesh', 'priya', 'vikas', 'sneha', 'anil', 'kavita', 'mohan', 'rekha', 'suresh', 'lata', 'amit', 'seema', 'manoj', 'deepa', 'nilesh', 'geeta', 'sameer', 'pooja'];

// Three fixed, human-chosen offenders (store index / staff index):
const REFUND_OFFENDER = { store: 1, index: 2 };   // Bandra -> demo_sneha
const RECON_OFFENDER = { store: 3, index: 1 };    // Powai  -> demo_suresh
const MANUAL_OFFENDER = { store: 2, index: 1 };   // Juhu   -> demo_kavita

if (STORES < REFUND_OFFENDER.store + 1 || STORES < RECON_OFFENDER.store + 1 || STORES < MANUAL_OFFENDER.store + 1) {
  console.error(`This offer schema needs at least ${Math.max(REFUND_OFFENDER.store, RECON_OFFENDER.store, MANUAL_OFFENDER.store) + 1} stores.`);
  process.exit(1);
}
if (STAFF_PER_STORE < 3) {
  console.error('This offer schema needs at least 3 staff per store (offenders land at staff indices 1 and 2).');
  process.exit(1);
}

// ── Dates ─────────────────────────────────────────────────────────────────
const todayStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()));
const pad = (n) => String(n).padStart(2, '0');
const dayDate = (dayIdx) => {
  const d = new Date(todayStart.getTime() - (DAYS - 1 - dayIdx) * 86400000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};
const ts = (dayIdx, hour) => {
  const d = new Date(todayStart.getTime() - (DAYS - 1 - dayIdx) * 86400000);
  d.setUTCHours(hour, Math.floor(rand() * 60), Math.floor(rand() * 60), 0);
  return `${dayDate(dayIdx)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
};
const START_DATE = dayDate(0);
const END_DATE = dayDate(DAYS - 1);

// ── DB boot ───────────────────────────────────────────────────────────────
initializeDatabase();
rbacMigration.up({ db, dryRun: false });
migration0009.up({ db, dryRun: false });

const insert = {
  store: db.prepare(`INSERT INTO stores (id, name, address, phone, is_active, is_default, created_at, updated_at) VALUES (?,?,?,?,1,0,?,?)`),
  user: db.prepare(`INSERT INTO users (id, username, email, password, role, store_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)`),
  userRole: db.prepare(`INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?,?)`),
  category: db.prepare(`INSERT INTO categories (id, name, description, created_at, updated_at) VALUES (?,?,?,?,?)`),
  supplier: db.prepare(`INSERT INTO suppliers (id, name, contact_person, phone, email, address, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)`),
  product: db.prepare(`INSERT INTO products (id, name, barcode, category_id, supplier_id, store_id, price, cost_price, quantity_in_stock, unit, low_stock_threshold, lead_time_days, reorder_quantity, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`),
  genesis: db.prepare(`INSERT INTO stock_adjustments (id, product_id, quantity_change, previous_quantity, new_quantity, reason, reference_id, reference_type, notes, adjusted_by, store_id, created_at) VALUES (?,?,?,?,?,'count',NULL,'product_create',?,?,?,?)`),
  sale: db.prepare(`INSERT INTO sales (id, invoice_number, created_by, store_id, subtotal, tax_amount, discount_amount, total_amount, payment_method, idempotency_key, sale_date, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,NULL,?,?,?)`),
  saleItem: db.prepare(`INSERT INTO sale_items (id, sale_id, product_id, quantity, unit_price, total_price, created_at) VALUES (?,?,?,?,?,?,?)`),
  refund: db.prepare(`INSERT INTO refunds (id, refund_number, sale_id, store_id, refund_amount, reason, refund_method, idempotency_key, processed_by, created_at) VALUES (?,?,?,?,?,?,?,NULL,?,?)`),
  reconciliation: db.prepare(`INSERT INTO reconciliations (id, shift_date, cashier_id, store_id, expected_cash, expected_card, expected_upi, counted_cash, counted_card, counted_upi, variance_total, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`),
  adjustment: db.prepare(`INSERT INTO stock_adjustments (id, product_id, quantity_change, previous_quantity, new_quantity, reason, reference_id, reference_type, notes, adjusted_by, store_id, created_at) VALUES (?,?,?,?,?,?,NULL,NULL,?,?,?,?)`),
};

// ── Catalog ───────────────────────────────────────────────────────────────
const CATEGORIES = [
  ['cat_staples', 'Staples', 'Rice, dals, flours, oils'],
  ['cat_beverages', 'Beverages', 'Tea, coffee, cold drinks'],
  ['cat_dairy', 'Dairy', 'Milk, curd, paneer'],
  ['cat_snacks', 'Snacks', 'Biscuits, chips, namkeen'],
  ['cat_personal', 'Personal Care', 'Soap, shampoo, hygiene'],
  ['cat_household', 'Household', 'Detergent, cleaners'],
];
const SUPPLIERS = [
  ['sup_1', 'Balaji Distributors', 'Ramesh Gupta', '9820000001', 'ramesha@balaji.example', 'Lalbaug, Mumbai'],
  ['sup_2', 'FreshFarm Supply Co', 'Sunita Patil', '9820000002', 'sunita@freshfarm.example', 'Vashi APMC, Navi Mumbai'],
  ['sup_3', 'DailyMart Wholesale', 'Imran Shaikh', '9820000003', 'imran@dailymart.example', 'Crawford Market, Mumbai'],
  ['sup_4', 'Sahakar Traders', 'Vijay Naik', '9820000004', 'vijay@sahakar.example', 'Borivali, Mumbai'],
];
// [name, categoryId, unit, basePrice, baseCost, baseQty]
const PRODUCT_TEMPLATES = [
  ['Basmati Rice 5kg', 'cat_staples', 'Bag', 560, 510, 120],
  ['Toor Dal 1kg', 'cat_staples', 'Packet', 165, 148, 200],
  ['Sunflower Oil 1L', 'cat_staples', 'Bottle', 135, 122, 250],
  ['Sugar 1kg', 'cat_staples', 'Packet', 45, 40, 300],
  ['Wheat Atta 5kg', 'cat_staples', 'Bag', 310, 285, 150],
  ['Masala Tea 500g', 'cat_beverages', 'Pouch', 240, 218, 180],
  ['Filter Coffee 100g', 'cat_beverages', 'Pack', 190, 172, 160],
  ['Cold Drink 750ml', 'cat_beverages', 'Bottle', 45, 38, 260],
  ['Milk 1L Tetra', 'cat_dairy', 'Carton', 30, 26, 350],
  ['Curd 400g', 'cat_dairy', 'Cup', 35, 30, 220],
  ['Paneer 200g', 'cat_dairy', 'Pack', 120, 106, 90],
  ['Marie Biscuits 200g', 'cat_snacks', 'Pack', 30, 25, 280],
  ['Potato Chips 90g', 'cat_snacks', 'Pack', 20, 16, 320],
  ['Bathing Soap 100g', 'cat_personal', 'Bar', 35, 30, 400],
  ['Shampoo 180ml', 'cat_personal', 'Bottle', 165, 150, 160],
  ['Detergent Powder 1kg', 'cat_household', 'Pouch', 95, 86, 180],
  ['Fortune Sunflower Oil Tin 15L', 'cat_staples', 'Tin(15L)', 1850, 1730, 1500],
];

const productRun = db.transaction(() => {
  // Create stores
  for (let s = 0; s < STORES; s++) {
    const id = `demo_store_${s}`;
    const area = STORE_AREAS[s % STORE_AREAS.length];
    const name = `DEMO — ${area} Mini Mart`;
    const phone = `9820${String(100000 + Math.floor(rand() * 899999))}`;
    const now = ts(s % DAYS, 9);
    insert.store.run(id, name, `${area} Main Road, Mumbai`, phone, now, now);
  }

  for (const [id, name, desc] of CATEGORIES) insert.category.run(id, name, desc, '2026-01-01 09:00:00', '2026-01-01 09:00:00');
  for (const [id, name, cp, ph, em, addr] of SUPPLIERS) insert.supplier.run(id, name, cp, ph, em, addr, '2026-01-01 09:00:00', '2026-01-01 09:00:00');

  const catalog = [];
  for (let s = 0; s < STORES; s++) {
    const variation = uniform(0.92, 1.08);
    const storeProducts = [];
    PRODUCT_TEMPLATES.forEach(([name, cat, unit, price, cost, qty], i) => {
      const isOilTin = name.includes('15L');
      const finalPrice = Math.round(price * variation);
      const finalCost = Math.round(cost * variation);
      const genesisQty = isOilTin ? 1500 : rint(qty * uniform(0.9, 1.2));
      const id = `demo_prod_${s}_${i}`;
      const now = ts(s % DAYS, 9);
      insert.product.run(
        id, name, `890${String(10000000 + s * 100 + i)}`, cat, pick(SUPPLIERS.map(x => x[0])), `demo_store_${s}`,
        finalPrice, finalCost, genesisQty, unit, 10, 7, rint(finalCost * 6), now, now,
      );
      insert.genesis.run(generateId(), id, genesisQty, 0, genesisQty, `Initial stock (demo genesis)`, 'system-user', `demo_store_${s}`, now);
      storeProducts.push({ id, name, price: finalPrice, cost: finalCost, unit });
    });
    catalog.push(storeProducts);
  }
  return catalog;
});

const catalog = productRun();

// ── Users ─────────────────────────────────────────────────────────────────
const passwordHash = await hashPassword(PASSWORD);
const cashiers = [];
for (let s = 0; s < STORES; s++) {
  for (let c = 0; c < STAFF_PER_STORE; c++) {
    const name = CASHIER_NAMES[(s * STAFF_PER_STORE + c) % CASHIER_NAMES.length];
    const id = `demo_user_${s}_${c}`;
    const username = `demo_${name}`;
    const now = ts(s % DAYS, 8);
    insert.user.run(id, username, `${username}@demo.local`, passwordHash, 'staff', `demo_store_${s}`, now, now);
    insert.userRole.run(id, 'cashier');
    cashiers.push({ id, username, store: s, index: c, name });
  }
}
const adminNow = ts(0, 8);
insert.user.run('demo_admin', 'demo_admin', 'demo_admin@demo.local', passwordHash, 'admin', null, adminNow, adminNow);
insert.userRole.run('demo_admin', 'admin');

const byStoreStaff = (s, c) => cashiers[s * STAFF_PER_STORE + c];
const refundOffender = byStoreStaff(REFUND_OFFENDER.store, REFUND_OFFENDER.index);
const reconOffender = byStoreStaff(RECON_OFFENDER.store, RECON_OFFENDER.index);
const manualOffender = byStoreStaff(MANUAL_OFFENDER.store, MANUAL_OFFENDER.index);

console.log(`seeded ${STORES} stores, ${cashiers.length} cashiers, 1 cross-store demo_admin`);
console.log(`offenders → refund: ${refundOffender.username} | recon: ${reconOffender.username} | manual: ${manualOffender.username}`);

// ── Sales ─────────────────────────────────────────────────────────────────
let invSeq = 0;
let refSeq = 0;

const salesRun = db.transaction(() => {
  const salesToday = []; // { by, day, method, total, id } for reconciliation expecteds
  let priorSales = [];  // per cashier: [{ id, total, day, store }]

  for (let day = 0; day < DAYS; day++) {
    const dateStr = dayDate(day);
    const isWeekend = day % 7 === 5 || day % 7 === 6;
    for (const cashier of cashiers) {
      const nSales = rint((isWeekend ? 13 : 9) * uniform(0.85, 1.15));
      for (let k = 0; k < nSales; k++) {
        const storeId = `demo_store_${cashier.store}`;
        const products = catalog[cashier.store];
        const nItems = 1 + Math.floor(rand() * 3);
        const chosen = [];
        for (let i = 0; i < nItems; i++) {
          const idx = Math.floor(rand() * (products.length - 1)); // never the oil tin for tiny sales
          chosen.push(products[idx]);
        }
        let subtotal = 0;
        const lines = chosen.map(p => {
          const qty = 1 + Math.floor(rand() * 3);
          const lineTotal = round2(qty * p.price);
          subtotal += lineTotal;
          return { p, qty, lineTotal };
        });
        const discount = rand() < 0.08 ? round2(subtotal * uniform(0.05, 0.15)) : 0;
        const tax = round2((subtotal - discount) * 0.18);
        const total = round2(subtotal + tax - discount);
        const method = (() => { const r = rand(); return r < 0.42 ? 'cash' : r < 0.82 ? 'upi' : 'card'; })();
        const salesId = generateId();
        const hour = 9 + Math.floor(rand() * 11);
        const createdAt = ts(day, hour);
        insert.sale.run(
          salesId, `INV-D${String(cashier.store + 1).padStart(2, '0')}-${String(++invSeq).padStart(6, '0')}`,
          cashier.id, storeId, round2(subtotal), tax, discount, total, method, createdAt, createdAt, createdAt,
        );
        for (const { p, qty, lineTotal } of lines) {
          insert.saleItem.run(generateId(), salesId, p.id, qty, p.price, lineTotal, createdAt);
        }
        priorSales.push({ id: salesId, total, day, store: cashier.store, by: cashier.id });
        salesToday.push({ by: cashier.id, day, method, total });
      }
    }
  }

  // Cashier payable fixtures for reconciliations below.
  let reconDays = Array.from({ length: DAYS }, () => ({}));
  for (const s of salesToday) {
    const key = `${s.by}|${s.day}`;
    if (!reconDays[s.day][key]) reconDays[s.day][key] = { cash: 0, upi: 0, card: 0 };
    reconDays[s.day][key][s.method] += s.total;
  }

  // ── Refunds ─────────────────────────────────────────────────────────────
  // Normal cashiers: ~1-1.6% of their own sales $ refunded, spread across the
  // whole window. Refund offender: ~25% of their LAST-30-DAY sales $ refunded,
  // every refund inside the last 30 days.
  const makeRefunds = (cashier, isOffender) => {
    const by = cashier.id;
    const theirSales = priorSales.filter(x => x.by === by);
    if (isOffender) {
      const last30 = theirSales.filter(x => x.day >= DAYS - 30);
      const budget = 0.25 * last30.reduce((a, b) => a + b.total, 0);
      const sales = [...last30];
      const budgetRemaining = { v: budget };
      let guard = 0;
      while (budgetRemaining.v > 500 && sales.length && guard++ < 2000) {
        const sale = sales.splice(Math.floor(rand() * sales.length), 1)[0];
        const amt = round2(Math.min(budgetRemaining.v, sale.total * uniform(0.4, 0.85)));
        budgetRemaining.v -= amt;
        const relDay = Math.min(DAYS - 1, sale.day + 1 + Math.floor(rand() * 4));
        const at = ts(relDay, 10 + Math.floor(rand() * 8));
        insert.refund.run(
          generateId(), `REF-D${String(cashier.store + 1).padStart(2, '0')}-${String(++refSeq).padStart(6, '0')}`,
          sale.id, `demo_store_${cashier.store}`, amt, 'customer return / exchange', 'cash', by, at,
        );
      }
    } else {
      const salesTotal = theirSales.reduce((a, b) => a + b.total, 0);
      const budget = salesTotal * uniform(0.008, 0.016);
      const sales = [...theirSales];
      const budgetRemaining = { v: budget };
      let guard = 0;
      while (budgetRemaining.v > 300 && sales.length && guard++ < 2000) {
        const sale = sales.splice(Math.floor(rand() * sales.length), 1)[0];
        const amt = round2(Math.min(budgetRemaining.v, sale.total * uniform(0.35, 0.7)));
        budgetRemaining.v -= amt;
        const relDay = Math.min(DAYS - 1, sale.day + 1 + Math.floor(rand() * 6));
        const at = ts(relDay, 10 + Math.floor(rand() * 8));
        insert.refund.run(
          generateId(), `REF-D${String(cashier.store + 1).padStart(2, '0')}-${String(++refSeq).padStart(6, '0')}`,
          sale.id, `demo_store_${cashier.store}`, amt, 'customer return', 'cash', by, at,
        );
      }
    }
  };

  for (const cashier of cashiers) makeRefunds(cashier, cashier.id === refundOffender.id);

  // ── Reconciliations ─────────────────────────────────────────────────────
  // One shift reconciliation per cashier per day. Normal cashiers: drawer
  // comes up short ~28% of shifts (small amounts), otherwise matches/over.
  // Recon offender: short EVERY shift; magnitude grows over the window and
  // escalates hard in the final 14 days.
  for (let day = 0; day < DAYS; day++) {
    for (const cashier of cashiers) {
      const storeId = `demo_store_${cashier.store}`;
      const fixture = reconDays[day][`${cashier.id}|${day}`] || { cash: 0, upi: 0, card: 0 };
      const isOffender = cashier.id === reconOffender.id;
      let variance;
      if (isOffender) {
        const daysAgo = DAYS - 1 - day;
        const surge = daysAgo <= 14 ? (15 - daysAgo) * 12 : 0;
        variance = -(25 + day * 1.4 + surge + uniform(0, 40));
      } else {
        variance = rand() < 0.28 ? -uniform(10, 140) : uniform(0, 60);
      }
      const countedCash = round2(fixture.cash + variance);
      const at = ts(day, 21);
      insert.reconciliation.run(
        generateId(), at, cashier.id, storeId,
        round2(fixture.cash), round2(fixture.card), round2(fixture.upi),
        countedCash, fixture.card, fixture.upi, round2(variance),
        isOffender && day >= DAYS - 14 ? 'drawer consistently short, escalating' : null,
        cashier.id, at,
      );
    }
  }

  // ── Manual stock adjustments ────────────────────────────────────────────
  // Every cashier does routine stock counts (~1 per 6 days). Mostly small,
  // mildly negative net effect. The manual offender logs ~27 'count' rows on
  // the high-value oil tin over the last 27 days, ~-27 units each (net ≈ -726),
  // notes mostly just "count" — the shrinkage-without-explanation story.
  const ledgerQty = new Map(); // productId -> live ledger quantity
  for (const row of db.prepare('SELECT id, quantity_in_stock AS q FROM products').all()) ledgerQty.set(row.id, row.q);
  const qtyNow = (pid) => ledgerQty.get(pid) ?? 0;

  for (const cashier of cashiers) {
    const storeProds = catalog[cashier.store];
    const isOffender = cashier.id === manualOffender.id;
    const nCounts = isOffender ? 27 : Math.max(6, Math.floor(DAYS / 6));
    for (let c = 0; c < nCounts; c++) {
      let product, change;
      if (isOffender) {
        product = catalog[MANUAL_OFFENDER.store][16];
        change = -Math.floor(20 + uniform(0, 15));
      } else {
        product = pick(storeProds.filter(p => p.id !== `demo_prod_${cashier.store}_16`));
        change = rand() < 0.4 ? -Math.floor(1 + uniform(0, 5)) : Math.floor(1 + uniform(0, 7));
      }
      const prev = qtyNow(product.id);
      const next = prev + change;
      ledgerQty.set(product.id, next);
      const countDay = isOffender ? DAYS - nCounts + c : Math.floor(uniform(0, DAYS));
      const at = ts(countDay, 9 + Math.floor(rand() * 4));
      insert.adjustment.run(
        generateId(), product.id, change, prev, next,
        isOffender ? (c % 5 === 0 ? 'manual_adjustment' : 'count') : (rand() < 0.5 ? 'count' : rand() < 0.5 ? 'damage' : 'manual_adjustment'),
        isOffender ? (c % 3 === 0 ? '' : 'count') : (rand() < 0.25 ? '' : 'periodic shelf count'),
        cashier.id, `demo_store_${cashier.store}`, at,
      );
    }
  }
  return { sales: invSeq, refunds: refSeq, reconDays };
});

salesRun();

// ── Report / summary ──────────────────────────────────────────────────────
const counts = {
  sales: db.prepare('SELECT COUNT(*) c FROM sales').get().c,
  saleItems: db.prepare('SELECT COUNT(*) c FROM sale_items').get().c,
  refunds: db.prepare('SELECT COUNT(*) c FROM refunds').get().c,
  reconciliations: db.prepare('SELECT COUNT(*) c FROM reconciliations').get().c,
  adjustments: db.prepare('SELECT COUNT(*) c FROM stock_adjustments').get().c,
};

console.log('\n===== DEMO DATABASE SEEDED =====');
console.log(`  db        : ${demoDbPath}`);
console.log(`  window    : ${START_DATE} → ${END_DATE} (${DAYS} days)`);
console.log(`  sales     : ${counts.sales} (${counts.saleItems} line items)`);
console.log(`  refunds   : ${counts.refunds}`);
console.log(`  recons    : ${counts.reconciliations}`);
console.log(`  adjustments: ${counts.adjustments}`);
console.log(`  login     : demo_admin@demo.local / ${PASSWORD}`);
console.log('  to verify : node scripts/check-demo-anomalies.mjs');

db.close();