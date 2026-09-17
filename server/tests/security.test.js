import request from 'supertest';
import app from '../src/app.js';
import db, { initializeDatabase } from '../src/config/schema.js';
import { User } from '../src/models/User.js';
import { Store } from '../src/models/Store.js';
import { Product } from '../src/models/Product.js';
import { Category } from '../src/models/Category.js';
import { Supplier } from '../src/models/Supplier.js';
import { Transfer } from '../src/models/Transfer.js';
import { StockAdjustment } from '../src/models/StockAdjustment.js';
import { hashPassword } from '../src/utils/password.js';
import rbacMigration from '../migrations/0007_add_rbac.js';

// Regression coverage for security/functional fixes:
//  1. Search no longer leaks user info to non-privileged callers and is scoped
//     to the caller's store (users gated behind users:read, email admin-only).
//  2. Transfer no longer decrement-then-reincrements the same row — it relocates
//     the product atomically.
//  3. GET /api/transfers/:id is store-scoped (non-admins get 404 for transfers
//     that do not touch their store).
//  4. Product write endpoints (update/delete/stock) are store-scoped — staff at
//     one store cannot mutate products belonging to another store.
//  5. Partial transfers are rejected because the single-row product schema cannot
//     split stock across stores.

const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let storeA, storeB, storeC;
let adminToken, staffToken, staffOtherToken, viewerToken;
let victimUser, colleagueUser;
let transferId;
let idorProduct;

const auth = (token) => (req) => req.set('Authorization', `Bearer ${token}`);

const login = async (user, password) => {
  const res = await request(app)
    .post('/api/users/login')
    .send({ email: user.email, password });
  expect(res.status).toBe(200);
  return res.body.data.token;
};

beforeAll(async () => {
  initializeDatabase();

  // Seed RBAC roles/permissions so the users:read gating is deterministic
  // regardless of whether migrations have been run against this DB.
  rbacMigration.up({ db, dryRun: false });

  storeA = Store.create(`StoreA_${suffix}`, '1 Alpha St', '111');
  storeB = Store.create(`StoreB_${suffix}`, '2 Beta St', '222');
  storeC = Store.create(`StoreC_${suffix}`, '3 Gamma St', '333');

  const admin = User.create(`adminSec_${suffix}`, `adminSec_${suffix}@test.com`, await hashPassword('Admin@123'), 'admin');
  const staff = User.create(`staffSec_${suffix}`, `staffSec_${suffix}@test.com`, await hashPassword('Staff@123'), 'staff', storeA.id);
  const staffOther = User.create(`staffOth_${suffix}`, `staffOth_${suffix}@test.com`, await hashPassword('Other@123'), 'staff', storeC.id);

  // This account doubles as the search "product search but no user listing"
  // actor. The /api/search endpoint now requires products:read (which cashier
  // holds) but must never reveal users to an account without users:read.
  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(staff.id, 'cashier');

  // A staff-role account is granted users:read by pinning it to the seeded
  // "viewer" role via user_roles (the users.role column only allows
  // admin/staff, so role grants must go through the junction table). This
  // exercises the users:read-without-email path in search.
  const viewer = User.create(`viewerSec_${suffix}`, `viewerSec_${suffix}@test.com`, await hashPassword('View@123'), 'staff', storeA.id);
  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(viewer.id, 'viewer');

  // The "leak target" lives at a different store (storeB); the colleague shares
  // storeA with the staff/viewer callers. Unique, underscore-free usernames make
  // the FTS5 match reliable.
  victimUser = User.create(`v_sek${suffix}`, `victim_${suffix}@test.com`, await hashPassword('X@123'), 'staff', storeB.id);
  colleagueUser = User.create(`c_seq${suffix}`, `colleague_${suffix}@test.com`, await hashPassword('C@123'), 'staff', storeA.id);

  adminToken = await login(admin, 'Admin@123');
  staffToken = await login(staff, 'Staff@123');
  staffOtherToken = await login(staffOther, 'Other@123');
  viewerToken = await login(viewer, 'View@123');
});

afterAll(() => {
  db.close();
});

describe('Security: search user-info leak', () => {
  test('staff (no users:read) never receives user results', async () => {
    const res = await auth(staffToken)(request(app).get('/api/search'))
      .query({ q: `v_sek${suffix}` });
    expect(res.status).toBe(200);
    expect(res.body.data.users).toEqual([]);
  });

  test('admin receives user results including email', async () => {
    const res = await auth(adminToken)(request(app).get('/api/search'))
      .query({ q: `v_sek${suffix}` });
    expect(res.status).toBe(200);
    const hit = res.body.data.users.find(u => u.id === victimUser.id);
    expect(hit).toBeDefined();
    expect(hit.email).toBe(victimUser.email);
  });

  test('viewer (users:read) sees scoped users but no email', async () => {
    // Colleague shares the caller's store (storeA) -> returned, email suppressed.
    const res = await auth(viewerToken)(request(app).get('/api/search'))
      .query({ q: `c_seq${suffix}` });
    expect(res.status).toBe(200);
    const hit = res.body.data.users.find(u => u.id === colleagueUser.id);
    expect(hit).toBeDefined();
    expect(hit.email).toBe(null);
    if ('email' in hit) expect(hit.email).toBe(null);

    // The victim at storeB is out of scope -> must not appear at all.
    const resB = await auth(viewerToken)(request(app).get('/api/search'))
      .query({ q: `v_sek${suffix}` });
    expect(res.status).toBe(200);
    expect(resB.body.data.users.find(u => u.id === victimUser.id)).toBeUndefined();
  });
});

describe('Security: transfer no-op regression (relocation, not decrement/re-increment)', () => {
  let category, supplier, user;

  beforeAll(() => {
    category = Category.create(`catSec_${suffix}`);
    supplier = Supplier.create(`supSec_${suffix}`);
    user = User.create(`actor_${suffix}`, `actor_${suffix}@test.com`, 'password123', 'staff', storeA.id);
  });

  test('relocates the product row atomically without touching its quantity', () => {
    const product = Product.create({
      name: `tp_prod_${suffix}`,
      barcode: `TPBC_${suffix}`,
      categoryId: category.id,
      supplierId: supplier.id,
      price: 50,
      costPrice: 30,
      unit: 'pcs',
      quantity: 100,
      lowStockThreshold: 10,
      storeId: storeA.id
    });

    const transfer = Transfer.create({
      productId: product.id,
      fromStoreId: storeA.id,
      toStoreId: storeB.id,
      quantity: 100,
      transferredBy: user.id,
      notes: 'regression'
    });

    // The product now belongs to the destination store...
    const moved = Product.findById(product.id);
    expect(moved.store_id).toBe(storeB.id);
    // ...and its stock was NOT zeroed-then-refilled: it holds the full quantity.
    expect(moved.quantity_in_stock).toBe(100);

    // Transfer record captures the real destination and quantity.
    expect(transfer.from_store_id).toBe(storeA.id);
    expect(transfer.to_store_id).toBe(storeB.id);
    expect(transfer.quantity).toBe(100);

    // Audit trail: one negative source entry and one positive destination entry,
    // both tagged with the transfer reference and the correct per-store quantity.
    const adjustments = StockAdjustment.getByProduct(product.id)
      .filter(a => a.reason === 'other' && a.reference_type === 'transfer');
    expect(adjustments).toHaveLength(2);

    const out = adjustments.find(a => a.store_id === storeA.id);
    const incoming = adjustments.find(a => a.store_id === storeB.id);
    expect(out.quantity_change).toBe(-100);
    expect(out.previous_quantity).toBe(100);
    expect(out.new_quantity).toBe(0);
    expect(incoming.quantity_change).toBe(100);
    expect(incoming.previous_quantity).toBe(0);
    expect(incoming.new_quantity).toBe(100);

    transferId = transfer.id;
  });

  test('rejects transferring to the same store', () => {
    const product = Product.create({
      name: `tp_same_${suffix}`,
      barcode: `TPSAME_${suffix}`,
      categoryId: category.id,
      supplierId: supplier.id,
      price: 50,
      costPrice: 30,
      unit: 'pcs',
      quantity: 10,
      lowStockThreshold: 10,
      storeId: storeA.id
    });
    expect(() => Transfer.create({
      productId: product.id,
      fromStoreId: storeA.id,
      toStoreId: storeA.id,
      quantity: 5,
      transferredBy: user.id
    })).toThrow(/different/i);
  });

  test('rejects when quantity exceeds available stock', () => {
    const product = Product.create({
      name: `tp_over_${suffix}`,
      barcode: `TPOVER_${suffix}`,
      categoryId: category.id,
      supplierId: supplier.id,
      price: 50,
      costPrice: 30,
      unit: 'pcs',
      quantity: 5,
      lowStockThreshold: 10,
      storeId: storeA.id
    });
    expect(() => Transfer.create({
      productId: product.id,
      fromStoreId: storeA.id,
      toStoreId: storeB.id,
      quantity: 999,
      transferredBy: user.id
    })).toThrow(/Insufficient stock/);
  });
});

describe('Security: transfer store-scoping (IDOR)', () => {
  test('staff in the source store can read the transfer', async () => {
    expect(transferId).toBeDefined();
    const res = await auth(staffToken)(request(app).get(`/api/transfers/${transferId}`));
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(transferId);
  });

  test('staff in an unrelated store cannot read a transfer (404)', async () => {
    expect(transferId).toBeDefined();
    const res = await auth(staffOtherToken)(request(app).get(`/api/transfers/${transferId}`));
    expect(res.status).toBe(404);
  });

  test('admin can read any transfer', async () => {
    expect(transferId).toBeDefined();
    const res = await auth(adminToken)(request(app).get(`/api/transfers/${transferId}`));
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(transferId);
  });
});

describe('Security: product write-path store scoping (IDOR)', () => {
  let category, supplier, adminAToken, adminBToken, fullBody;

  beforeAll(async () => {
    category = Category.create(`idorCat_${suffix}`);
    supplier = Supplier.create(`idorSup_${suffix}`);
    idorProduct = Product.create({
      name: `idorProd_${suffix}`,
      barcode: `IDOR_${suffix}`,
      categoryId: category.id,
      supplierId: supplier.id,
      price: 25,
      costPrice: 15,
      unit: 'pcs',
      quantity: 42,
      lowStockThreshold: 5,
      storeId: storeA.id
    });

    fullBody = {
      name: idorProduct.name,
      categoryId: idorProduct.category_id,
      supplierId: idorProduct.supplier_id,
      price: 25,
      costPrice: 15,
      unit: 'pcs'
    };

    // Two admin tokens: one scoped to storeA, one to storeB.
    // Admins bypass RBAC but the store-scope guard in productController
    // checks req.user.store_id regardless of role.
    const adminForA = User.create(`admA_${suffix}`, `admA_${suffix}@test.com`, await hashPassword('AdmA@123'), 'admin');
    const adminForB = User.create(`admB_${suffix}`, `admB_${suffix}@test.com`, await hashPassword('AdmB@123'), 'admin');
    adminAToken = await login(adminForA, 'AdmA@123');
    adminBToken = await login(adminForB, 'AdmB@123');
  });

  test('updateProduct returns 404 for cross-store access', async () => {
    const res = await auth(adminBToken)(request(app)
      .put(`/api/products/${idorProduct.id}`)
      .set('X-Store-Id', storeB.id)
      .send({ ...fullBody, name: 'HACKED' }));
    expect(res.status).toBe(404);
    expect(Product.findById(idorProduct.id).name).toBe(idorProduct.name);
  });

  test('deleteProduct returns 404 for cross-store access', async () => {
    const res = await auth(adminBToken)(request(app)
      .delete(`/api/products/${idorProduct.id}`)
      .set('X-Store-Id', storeB.id));
    expect(res.status).toBe(404);
    expect(Product.findById(idorProduct.id)).toBeDefined();
  });

  test('updateStock returns 404 for cross-store access', async () => {
    const res = await auth(adminBToken)(request(app)
      .patch(`/api/products/${idorProduct.id}/stock`)
      .set('X-Store-Id', storeB.id)
      .send({ quantity: 999, reason: 'manual_adjustment' }));
    expect(res.status).toBe(404);
    expect(Product.findById(idorProduct.id).quantity_in_stock).toBe(42);
  });

  test('updateProduct succeeds for same-store access', async () => {
    const res = await auth(adminAToken)(request(app)
      .put(`/api/products/${idorProduct.id}`)
      .set('X-Store-Id', storeA.id)
      .send({ ...fullBody, name: 'UpdatedWithinStore' }));
    expect(res.status).toBe(200);
    expect(Product.findById(idorProduct.id).name).toBe('UpdatedWithinStore');
  });

  test('updateStock succeeds for same-store access', async () => {
    const res = await auth(adminAToken)(request(app)
      .patch(`/api/products/${idorProduct.id}/stock`)
      .set('X-Store-Id', storeA.id)
      .send({ quantity: 50, reason: 'manual_adjustment' }));
    expect(res.status).toBe(200);
    expect(Product.findById(idorProduct.id).quantity_in_stock).toBe(50);
  });
});

describe('Security: partial transfer rejection', () => {
  let category, supplier, user;

  beforeAll(() => {
    category = Category.create(`partCat_${suffix}`);
    supplier = Supplier.create(`partSup_${suffix}`);
    user = User.create(`ptActor_${suffix}`, `ptActor_${suffix}@test.com`, 'password123', 'staff', storeA.id);
  });

  test('rejects transfer when requested quantity < product stock', () => {
    const product = Product.create({
      name: `partialProd_${suffix}`,
      barcode: `PARTIAL_${suffix}`,
      categoryId: category.id,
      supplierId: supplier.id,
      price: 10,
      costPrice: 5,
      unit: 'pcs',
      quantity: 100,
      lowStockThreshold: 10,
      storeId: storeA.id
    });

    expect(() => Transfer.create({
      productId: product.id,
      fromStoreId: storeA.id,
      toStoreId: storeB.id,
      quantity: 30,
      transferredBy: user.id
    })).toThrow(/Partial transfers are not supported/);

    // Verify product was NOT moved or modified.
    const after = Product.findById(product.id);
    expect(after.store_id).toBe(storeA.id);
    expect(after.quantity_in_stock).toBe(100);
  });

  test('succeeds when requested quantity === full stock', () => {
    const product = Product.create({
      name: `fullProd_${suffix}`,
      barcode: `FULLT_${suffix}`,
      categoryId: category.id,
      supplierId: supplier.id,
      price: 10,
      costPrice: 5,
      unit: 'pcs',
      quantity: 25,
      lowStockThreshold: 10,
      storeId: storeA.id
    });

    const transfer = Transfer.create({
      productId: product.id,
      fromStoreId: storeA.id,
      toStoreId: storeB.id,
      quantity: 25,
      transferredBy: user.id
    });

    expect(transfer.quantity).toBe(25);
    const moved = Product.findById(product.id);
    expect(moved.store_id).toBe(storeB.id);
    expect(moved.quantity_in_stock).toBe(25);
  });
});
