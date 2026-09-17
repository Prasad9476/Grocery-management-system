import request from 'supertest';
import app from '../src/app.js';
import db, { initializeDatabase } from '../src/config/schema.js';
import { User } from '../src/models/User.js';
import { Store } from '../src/models/Store.js';
import { Product } from '../src/models/Product.js';
import { Category } from '../src/models/Category.js';
import { Supplier } from '../src/models/Supplier.js';
import { Sale } from '../src/models/Sale.js';
import { Refund } from '../src/models/Refund.js';
import { Anomalies } from '../src/models/Anomalies.js';
import { hashPassword } from '../src/utils/password.js';
import rbacMigration from '../migrations/0007_add_rbac.js';
import migration0009 from '../migrations/0009_event_sourcing_idempotency.js';

// Anomaly detection proof. We seed a population of 20 well-behaved cashiers
// plus ONE cashier who habitually refunds most of what they sell, then assert
// that the z-score detector flags exactly the bad actor (unit level) and that
// the /api/reports/anomalies endpoint enforces reports:anomalies (403 for
// cashier, 200 for admin and manager).

const PASSWORD = 'Anomaly#Test9';
const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const START = '2000-01-01';
const END = '2099-12-31';

let store, category, supplier, product, badCashier;
let adminToken, managerToken, cashierToken;
let hashed;

const makeProduct = (name, qty) =>
  Product.create({
    name, barcode: `BAN${Math.random().toString().slice(2, 12)}`,
    categoryId: category.id, supplierId: supplier.id,
    costPrice: 6, unit: 'pcs', quantity: qty, price: 10, storeId: store.id,
    adjustedBy: null,
  });

const makeUser = (tag, role) => User.create(
  `${tag}_${suffix}`, `${tag}_${suffix}@test.com`, hashed, role, store.id
);

const SALE_ITEM = { quantity: 1, unitPrice: 10, total_price: 10 };

const login = async (u) => {
  const res = await request(app).post('/api/users/login').send({ email: u.email, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.data.token;
};

beforeAll(async () => {
  initializeDatabase();
  rbacMigration.up({ db, dryRun: false });
  migration0009.up({ db, dryRun: false });
  hashed = await hashPassword(PASSWORD);

  store = Store.create(`AnomStore_${suffix}`, '1 Anom St', '111');
  category = Category.create(`AnomCat_${suffix}`, 'Anom category');
  supplier = Supplier.create(`AnomSup_${suffix}`, 'anom', 'anom@x.com', '555');
  product = makeProduct(`AnomProd_${suffix}`, 10000);

  // 21 cashiers: 20 normal + 1 abuser.
  const normals = [];
  for (let i = 0; i < 20; i++) {
    const u = makeUser(`anomN${i}`, 'staff');
    db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(u.id, 'cashier');
    normals.push(u);
  }
  badCashier = makeUser('anomBAD', 'staff');
  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(badCashier.id, 'cashier');

  // Every normal cashier rings up 3 identical sales (meets the min-samples gate
  // of 3), none of which are ever refunded → refund rate 0.
  for (const u of normals) {
    for (let s = 0; s < 3; s++) {
      Sale.create(u.id, [{ productId: product.id, ...SALE_ITEM }], 0.18, 0, 'cash', null, store.id);
    }
  }

  // The abuser sells 5 items and refunds 4 of them → ~80% refund rate, which
  // must be a ≥3σ outlier against the 0% population.
  const badSales = [];
  for (let s = 0; s < 5; s++) {
    badSales.push(Sale.create(badCashier.id, [{ productId: product.id, ...SALE_ITEM }], 0.18, 0, 'cash', null, store.id));
  }
  for (let s = 0; s < 4; s++) {
    const saleId = badSales[s].id;
    const saleItemId = db.prepare('SELECT id FROM sale_items WHERE sale_id = ?').get(saleId).id;
    Refund.create(saleId, [{ saleItemId, quantity: 1 }], 'customer_return', badCashier.id, store.id);
  }

  // Tokens for the permission leg.
  const admin = makeUser('anomAdm', 'admin');
  const manager = makeUser('anomMgr', 'staff');
  const cashierPerm = makeUser('anomCsh', 'staff');
  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(manager.id, 'manager');
  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(cashierPerm.id, 'cashier');
  adminToken = await login(admin);
  managerToken = await login(manager);
  cashierToken = await login(cashierPerm);
});

afterAll(() => db.close());

describe('Anomaly detection (unit)', () => {
  test('flags exactly the high-refund-rate cashier, not the population', () => {
    const report = Anomalies.detect({ startDate: START, endDate: END, storeId: store.id });

    const flagged = report.anomalies.filter(a => a.type === 'refund-rate');
    expect(flagged.length).toBeGreaterThan(0);

    const users = new Set(flagged.map(a => a.userId));
    expect(users.size).toBe(1);
    expect(users.has(badCashier.id)).toBe(true);
    for (const a of flagged) {
      expect(a.zScore).toBeGreaterThan(3);
    }
  });

  test('no anomalies on a window with no data', () => {
    const report = Anomalies.detect({ startDate: '2099-01-01', endDate: '2099-01-02', storeId: store.id });
    expect(report.anomalyCount).toBe(0);
  });

  test('cross-store scope (storeId=null) does not crash and still flags the abuser', () => {
    // Regression: the refunds query previously hardcoded a store_id placeholder
    // that was never satisfied when storeId was null, throwing a range error
    // for any cross-store admin. The null branch must behave like the other two
    // metric queries (no store clause) and keep the population-wide detection.
    const report = Anomalies.detect({ startDate: START, endDate: END, storeId: null });
    const flagged = report.anomalies.filter(a => a.type === 'refund-rate');
    expect(flagged.some(a => a.userId === badCashier.id)).toBe(true);
  });
});

describe('Anomaly API + RBAC', () => {
  test('admin can read the report', async () => {
    const res = await request(app)
      .get(`/api/reports/anomalies?startDate=${START}&endDate=${END}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.anomalyCount).toBeGreaterThan(0);
  });

  test('manager can read the report (reports:anomalies via migration 0009)', async () => {
    const res = await request(app)
      .get(`/api/reports/anomalies?startDate=${START}&endDate=${END}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(res.status).toBe(200);
  });

  test('cashier is forbidden (no reports:anomalies)', async () => {
    const res = await request(app)
      .get(`/api/reports/anomalies?startDate=${START}&endDate=${END}`)
      .set('Authorization', `Bearer ${cashierToken}`);
    expect(res.status).toBe(403);
  });

  test('missing required dates → 400', async () => {
    const res = await request(app)
      .get('/api/reports/anomalies')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(400);
  });
});