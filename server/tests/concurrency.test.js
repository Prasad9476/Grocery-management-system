import request from 'supertest';
import * as fc from 'fast-check';
import app from '../src/app.js';
import db, { initializeDatabase } from '../src/config/schema.js';
import { User } from '../src/models/User.js';
import { Store } from '../src/models/Store.js';
import { Product } from '../src/models/Product.js';
import { Category } from '../src/models/Category.js';
import { Supplier } from '../src/models/Supplier.js';
import { Sale } from '../src/models/Sale.js';
import { Refund } from '../src/models/Refund.js';
import { hashPassword } from '../src/utils/password.js';
import rbacMigration from '../migrations/0007_add_rbac.js';
import migration0009 from '../migrations/0009_event_sourcing_idempotency.js';

// Item 1 — property-based concurrency fuzz.
//
// The DB is WAL-mode with synchronous transactions, so "concurrency" here is
// exercised as (a) bursts of concurrent HTTP POSTs racing the idempotency
// UNIQUE constraint and the in-transaction stock re-validation, and (b)
// fast-check-generated random event streams of sales/refunds/purchases whose
// ledger must always re-sum to `quantity_in_stock` and never go negative.

const PASSWORD = 'Concurrency#7';
const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let store, category, supplier, product, cashier;
let token;

const ledgerSum = (productId) =>
  db.prepare('SELECT IFNULL(SUM(quantity_change), 0) AS s FROM stock_adjustments WHERE product_id = ?').get(productId).s;

const qty = (productId) =>
  db.prepare('SELECT quantity_in_stock FROM products WHERE id = ?').get(productId).quantity_in_stock;

const newProduct = (name, stock) =>
  Product.create({
    name, barcode: `PB${Math.random().toString().slice(2, 12)}`,
    categoryId: category.id, supplierId: supplier.id,
    costPrice: 5, unit: 'pcs', quantity: stock, price: 12, storeId: store.id,
    adjustedBy: null,
  });

const saleItems = (p, quantity) => [{ productId: p.id, quantity, unitPrice: 12, total_price: 12 * quantity }];

const httpSale = (items, key) =>
  request(app).post('/api/sales')
    .send({
      items: items.map(i => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.unitPrice })),
      taxRate: 0.18, discountAmount: 0, paymentMethod: 'cash', store_id: store.id,
    })
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', key);

// fast-check may repeat an input value across runs, so idempotency keys must be
// unique PER property execution, not merely per input value. A monotonically
// increasing sequence guarantees fresh keys for every run.
const seq = (() => { let c = 0; return () => ++c; })();

beforeAll(async () => {
  initializeDatabase();
  rbacMigration.up({ db, dryRun: false });
  migration0009.up({ db, dryRun: false });

  store = Store.create(`FuzzStore_${suffix}`, '1 Fuzz St', '222');
  category = Category.create(`FuzzCat_${suffix}`, 'Fuzz category');
  supplier = Supplier.create(`FuzzSup_${suffix}`, 'fuzz', 'fuzz@x.com', '666');

  cashier = User.create(`fuzzC_${suffix}`, `fuzzC_${suffix}@test.com`, await hashPassword(PASSWORD), 'staff', store.id);
  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(cashier.id, 'cashier');

  const login = await request(app).post('/api/users/login').send({ email: cashier.email, password: PASSWORD });
  expect(login.status).toBe(200);
  token = login.body.data.token;
});

afterAll(async () => {
  // Give any in-flight supertest connections a tick to drain before closing the
  // shared DB handle, so express never handles a request against a closed DB.
  await new Promise(r => setTimeout(r, 100));
  db.close();
});

describe('Property: ledger always reconciles to quantity_in_stock', () => {
  test('under fast-check-randomized sale streams', () => {
    const start = 500;
    for (let run = 0; run < 1; run++) {
      const p = newProduct(`pg_${suffix}_${run}`, start);
      let sold = 0;

      fc.assert(
        fc.property(fc.array(fc.nat({ max: 5 }), { minLength: 1, maxLength: 40 }), (quantities) => {
          for (const q of quantities) {
            if (start - sold < q) break; // plan drifts into unfulfillable territory — stop, invariant still holds
            Sale.create(cashier.id, saleItems(p, q), 0.18, 0, 'cash', null, store.id);
            sold += q;
            expect(qty(p.id)).toBe(start - sold);
            expect(qty(p.id)).toBeGreaterThanOrEqual(0);
            expect(ledgerSum(p.id)).toBe(qty(p.id));
          }
        }),
        { numRuns: 25 }
      );

      expect(ledgerSum(p.id)).toBe(qty(p.id));
    }
  });

  test('under mixed sales/refunds the ledger still reconciles', () => {
    const start = 300;
    const p = newProduct(`px_${suffix}`, start);
    let sold = 0;
    const openSales = [];

    fc.assert(
      fc.property(
        fc.array(fc.record({ sell: fc.boolean(), q: fc.integer({ min: 1, max: 3 }) }), { minLength: 10, maxLength: 60 }),
        (plan) => {
          for (const step of plan) {
            if (step.sell) {
              if (qty(p.id) < step.q) continue;
              const s = Sale.create(cashier.id, saleItems(p, step.q), 0.18, 0, 'cash', null, store.id);
              sold += step.q;
              openSales.push({ sale: s, q: step.q });
              expect(qty(p.id)).toBe(start - sold);
            } else if (openSales.length) {
              const { sale, q: refundQty } = openSales.pop();
              const saleItemId = db.prepare('SELECT id FROM sale_items WHERE sale_id = ? LIMIT 1').get(sale.id).id;
              Refund.create(sale.id, [{ saleItemId, quantity: 1 }], 'fuzz', cashier.id, store.id);
              sold -= 1;
              expect(qty(p.id)).toBe(start - sold);
            }
            expect(qty(p.id)).toBeGreaterThanOrEqual(0);
            expect(ledgerSum(p.id)).toBe(qty(p.id));
          }
        }),
      { numRuns: 15 }
    );
  });
});

describe('Property: concurrent same-key POSTs commit exactly once', () => {
  test('N racing duplicate sales → one 201, N-1 replays, single stock decrement', () => {
    return fc.assert(
      fc.asyncProperty(fc.integer({ min: 4, max: 14 }), async (n) => {
        const p = newProduct(`ra_${suffix}_${n}`, 100);
        const key = `fuzz-same-${suffix}-${seq()}`;
        const before = qty(p.id);

        const results = await Promise.all(
          Array.from({ length: n }, () => httpSale(saleItems(p, 3), key))
        );

        const created = results.filter(r => r.status === 201);
        const replayed = results.filter(r => r.status === 200 && r.body && r.body.replay === true);
        expect(created.length).toBe(1);
        expect(replayed.length).toBe(n - 1);
        expect(qty(p.id)).toBe(before - 3);
        expect(ledgerSum(p.id)).toBe(qty(p.id));
      }),
      { numRuns: 6 }
    );
  }, 30000);

  test('concurrent distinct-key sales never stock a negative balance', () => {
    return fc.assert(
      fc.asyncProperty(fc.integer({ min: 5, max: 20 }), async (n) => {
        const p = newProduct(`di_${suffix}_${n}`, n * 2);
        const before = qty(p.id);
        const run = seq();

        const results = await Promise.all(
          Array.from({ length: n }, (_, i) => httpSale(saleItems(p, 2), `fuzz-dist-${suffix}-${run}-${i}`))
        );

        for (const r of results) expect(r.status).toBe(201);
        expect(qty(p.id)).toBe(before - 2 * n);
        expect(qty(p.id)).toBeGreaterThanOrEqual(0);
        expect(ledgerSum(p.id)).toBe(qty(p.id));
      }),
      { numRuns: 8 }
    );
  }, 30000);
});