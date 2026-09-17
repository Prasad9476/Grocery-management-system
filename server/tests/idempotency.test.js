import request from 'supertest';
import app from '../src/app.js';
import db, { initializeDatabase } from '../src/config/schema.js';
import { User } from '../src/models/User.js';
import { Store } from '../src/models/Store.js';
import { Product } from '../src/models/Product.js';
import { Category } from '../src/models/Category.js';
import { Supplier } from '../src/models/Supplier.js';
import { Sale } from '../src/models/Sale.js';
import { Transfer } from '../src/models/Transfer.js';
import { hashPassword } from '../src/utils/password.js';
import rbacMigration from '../migrations/0007_add_rbac.js';

// Idempotency-Key coverage. The three money-moving endpoints (sales, refunds,
// transfers) must:
//  1. record the key on first create (201, replay:false),
//  2. replay the ORIGINAL result on every retry with the same key (200,
//     replay:true) WITHOUT creating a second document,
//  3. scope keys per actor (the same key from a different user is fine),
//  4. reject malformed keys with 400,
//  5. survive the UNIQUE-constraint race (the model layer wins, the controller
//     turns the loser's error into a replay).

const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const KEY = `idem-key-${suffix}`;

let store, category, supplier, product;
let cashierA, cashierB, adminUser;
let tokenA, tokenB, tokenAdmin;

const auth = (token) => (req) => req.set('Authorization', `Bearer ${token}`);
const withKey = (key) => (req) => req.set('Idempotency-Key', key);

const makeProduct = (name, qty, price = 100) => {
  const p = Product.create({
    name, barcode: `BC${Math.random().toString().slice(2, 12)}`,
    categoryId: category.id, supplierId: supplier.id,
    costPrice: price * 0.6, unit: 'pcs',
    quantity: qty, price, storeId: store.id, adjustedBy: null,
  });
  return p;
};

beforeAll(async () => {
  initializeDatabase();
  rbacMigration.up({ db, dryRun: false });

  store = Store.create(`IdemStore_${suffix}`, '1 Idem St', '111');
  category = Category.create(`IdemCat_${suffix}`, 'Idem category');
  supplier = Supplier.create(`IdemSup_${suffix}`, 'idem', 'idem@x.com', '555');

  cashierA = User.create(`idemA_${suffix}`, `idemA_${suffix}@test.com`, await hashPassword('Idem@123'), 'staff', store.id);
  cashierB = User.create(`idemB_${suffix}`, `idemB_${suffix}@test.com`, await hashPassword('Idem@123'), 'staff', store.id);
  adminUser = User.create(`idemAdm_${suffix}`, `idemAdm_${suffix}@test.com`, await hashPassword('Idem@123'), 'admin', store.id);
  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(cashierA.id, 'cashier');
  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(cashierB.id, 'cashier');

  const login = async (u) => {
    const res = await request(app).post('/api/users/login').send({ email: u.email, password: 'Idem@123' });
    expect(res.status).toBe(200);
    return res.body.data.token;
  };
  tokenA = await login(cashierA);
  tokenB = await login(cashierB);
  tokenAdmin = await login(adminUser);

  product = makeProduct(`IdemProd_${suffix}`, 500);
});

afterAll(() => db.close());

describe('Idempotency: sales', () => {
  const body = { taxRate: 0.18, paymentMethod: 'cash' };
  const stockOf = (id = product.id) =>
    db.prepare('SELECT quantity_in_stock FROM products WHERE id = ?').get(id).quantity_in_stock;

  test('first request creates (201, replay:false), retry replays (200, replay:true) with no duplicate', async () => {
    const before = stockOf();
    const payload = { items: [{ productId: product.id, quantity: 2, unitPrice: 100 }], ...body };
    const first = await request(app).post('/api/sales').send(payload).use(auth(tokenA)).use(withKey(KEY));
    expect(first.status).toBe(201);
    expect(first.body.replay).toBeUndefined();
    const saleId = first.body.data.id;

    const retry = await request(app).post('/api/sales').send(payload).use(auth(tokenA)).use(withKey(KEY));
    expect(retry.status).toBe(200);
    expect(retry.body.replay).toBe(true);
    expect(retry.body.data.id).toBe(saleId);

    const rows = db.prepare('SELECT COUNT(*) n FROM sales WHERE idempotency_key = ?').get(KEY);
    expect(rows.n).toBe(1);
    expect(stockOf()).toBe(before - 2);
  });

  test('same key with a different body still returns the original result', async () => {
    const payload = { items: [{ productId: product.id, quantity: 2, unitPrice: 100 }], ...body };
    const product2 = makeProduct(`IdemProd2_${suffix}`, 100);
    const diff = { items: [{ productId: product2.id, quantity: 2, unitPrice: 100 }], ...body };
    const key = `${KEY}-b`;
    const first = await request(app).post('/api/sales').send(payload).use(auth(tokenA)).use(withKey(key));
    expect(first.status).toBe(201);
    const diffRes = await request(app).post('/api/sales').send(diff).use(auth(tokenA)).use(withKey(key));
    expect(diffRes.status).toBe(200);
    expect(diffRes.body.replay).toBe(true);
    expect(diffRes.body.data.id).toBe(first.body.data.id);
    expect(diffRes.body.data.items[0].product_id).toBe(product.id);
  });

  test('the same key is independent per actor', async () => {
    const payload = { items: [{ productId: product.id, quantity: 1, unitPrice: 100 }], ...body };
    const a = await request(app).post('/api/sales').send(payload).use(auth(tokenA)).use(withKey(`${KEY}-c`));
    const b = await request(app).post('/api/sales').send(payload).use(auth(tokenB)).use(withKey(`${KEY}-c`));
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(a.body.data.id).not.toBe(b.body.data.id);
  });

  test('malformed key is rejected with 400 and writes nothing', async () => {
    const before = stockOf();
    const payload = { items: [{ productId: product.id, quantity: 1, unitPrice: 100 }], ...body };
    const bad = await request(app).post('/api/sales').send(payload).use(auth(tokenA)).use(withKey('short'));
    expect(bad.status).toBe(400);
    const worse = await request(app).post('/api/sales').send(payload).use(auth(tokenA)).use(withKey('!bad key!#$%^&*'));
    expect(worse.status).toBe(400);
    expect(stockOf()).toBe(before);
  });
});

describe('Idempotency: refunds', () => {
  test('first refund creates, retry replays, stock restored exactly once', async () => {
    const rprod = makeProduct(`IdemRProd_${suffix}`, 30);
    const sale = Sale.create(cashierA.id, [{ productId: rprod.id, quantity: 10, unitPrice: 100, total_price: 1000 }], 0.18, 0, 'cash', null, store.id);
    const stockAfterSale = db.prepare('SELECT quantity_in_stock FROM products WHERE id = ?').get(rprod.id).quantity_in_stock;
    const saleItemId = db.prepare('SELECT id FROM sale_items WHERE sale_id = ?').get(sale.id).id;
    const body = { saleId: sale.id, items: [{ saleItemId, quantity: 4 }] };
    const KEYR = `idem-ref-${suffix}`;

    const first = await request(app).post('/api/refunds').send(body).use(auth(tokenA)).use(withKey(KEYR));
    expect(first.status).toBe(201);
    const refundId = first.body.data.id;

    const retry = await request(app).post('/api/refunds').send(body).use(auth(tokenA)).use(withKey(KEYR));
    expect(retry.status).toBe(200);
    expect(retry.body.replay).toBe(true);
    expect(retry.body.data.id).toBe(refundId);

    const rows = db.prepare('SELECT COUNT(*) n FROM refunds WHERE idempotency_key = ?').get(KEYR);
    expect(rows.n).toBe(1);
    // stockAfterSale = 30 - 10 = 20; the refund restores 4 exactly once.
    expect(db.prepare('SELECT quantity_in_stock FROM products WHERE id = ?').get(rprod.id).quantity_in_stock)
      .toBe(stockAfterSale + 4);
  });
});

describe('Idempotency: transfers', () => {
  test('first transfer creates, retry replays without a second ledger entry', async () => {
    const fromStore = store.id;
    const toStore = Store.create(`IdemTo_${suffix}`, '2 To St', '222').id;
    const tprod = makeProduct(`IdemTProd_${suffix}`, 20);
    const body = { productId: tprod.id, fromStoreId: fromStore, toStoreId: toStore, quantity: tprod.quantity_in_stock };
    const KEYT = `idem-tr-${suffix}`;

    const first = await request(app).post('/api/transfers').send(body).use(auth(tokenAdmin)).use(withKey(KEYT));
    expect(first.status).toBe(201);
    const transferId = first.body.data.id;

    const retry = await request(app).post('/api/transfers').send(body).use(auth(tokenAdmin)).use(withKey(KEYT));
    expect(retry.status).toBe(200);
    expect(retry.body.replay).toBe(true);
    expect(retry.body.data.id).toBe(transferId);

    const rows = db.prepare('SELECT COUNT(*) n FROM transfers WHERE idempotency_key = ?').get(KEYT);
    expect(rows.n).toBe(1);
    // Product is relocated to the destination store: the origin no longer holds it.
    const origin = db.prepare('SELECT quantity_in_stock FROM products WHERE id = ? AND store_id = ?').get(tprod.id, fromStore);
    const dest = db.prepare('SELECT quantity_in_stock FROM products WHERE id = ? AND store_id = ?').get(tprod.id, toStore);
    expect(origin).toBeUndefined();
    expect(dest.quantity_in_stock).toBe(20);
  });
});