import request from 'supertest';
import app from '../src/app.js';
import db, { initializeDatabase } from '../src/config/schema.js';
import { User } from '../src/models/User.js';
import { hashPassword } from '../src/utils/password.js';
import bcrypt from 'bcryptjs';

// Request-level (HTTP route) integration tests.
// These exercise the real API contract end-to-end — the boundary where
// frontend/backend mismatches (dashboard zeros, pie-chart labels) occur.

const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let adminToken;
let staffToken;
let categoryId;
let supplierId;
let productId;
let saleId;
let saleItemId;

const signed = (token) => set => ({ ...set, Authorization: `Bearer ${token}` });

const auth = (req, token = adminToken) => req.set('Authorization', `Bearer ${token}`);

beforeAll(async () => {
  initializeDatabase();
  const admin = User.create(`admin_${suffix}`, `admin_${suffix}@test.com`, await hashPassword('Admin@123'), 'admin');
  const staff = User.create(`staff_${suffix}`, `staff_${suffix}@test.com`, await hashPassword('Staff@123'), 'staff');

  const adminLogin = await request(app).post('/api/users/login').send({ email: admin.email, password: 'Admin@123' });
  const staffLogin = await request(app).post('/api/users/login').send({ email: staff.email, password: 'Staff@123' });

  expect(adminLogin.status).toBe(200);
  expect(staffLogin.status).toBe(200);
  adminToken = adminLogin.body.data.token;
  staffToken = staffLogin.body.data.token;
});

afterAll(() => {
  db.close();
});

describe('API: health & auth guard', () => {
  test('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  test('protected routes reject unauthenticated requests with 401', async () => {
    for (const r of [
      request(app).get('/api/products'),
      request(app).get('/api/sales'),
      request(app).get('/api/reports/dashboard/summary'),
      request(app).post('/api/categories').send({ name: 'X' }),
    ]) {
      const res = await r;
      expect(res.status).toBe(401);
    }
  });

  test('rate limiter returns 429 on excessive login attempts', async () => {
    const user = User.findByEmail(`admin_${suffix}@test.com`);
    // Use a low-cost hash for the spammed user so 25 sequential bcrypt compares
    // stay well under the test timeout even under parallel-worker CPU contention.
    const cheap = await bcrypt.hash('wrong-password', 4);
    db.prepare('UPDATE users SET password = ? WHERE id = ?').run(cheap, user.id);
    let status = 200;
    for (let i = 0; i < 25; i++) {
      const res = await request(app).post('/api/users/login').send({ email: user.email, password: 'wrong-password' });
      status = res.status;
      if (status === 429) break;
    }
    expect(status).toBe(429);
  }, 15000);
});

describe('API: category/supplier/product creation + guards', () => {
  test('admin can create a category', async () => {
    const res = await auth(request(app).post('/api/categories')).send({ name: `TestCat_${suffix}`, description: 'Integration' });
    expect(res.status).toBe(201);
    categoryId = res.body.data.id;
  });

  test('staff cannot create a category (admin-only)', async () => {
    const res = await auth(request(app).post('/api/categories'), staffToken).send({ name: `Nope_${suffix}` });
    expect(res.status).toBe(403);
  });

  test('placeholder-pattern category names are rejected', async () => {
    const res = await auth(request(app).post('/api/categories')).send({ name: `cat${Date.now()}` });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid/i);
  });

  test('admin can create a supplier and product', async () => {
    const sup = await auth(request(app).post('/api/suppliers')).send({ name: `TestSup_${suffix}` });
    expect(sup.status).toBe(201);
    supplierId = sup.body.data.id;

    const prod = await auth(request(app).post('/api/products')).send({
      name: `TestProduct_${suffix}`,
      categoryId,
      supplierId,
      price: 100,
      costPrice: 60,
      unit: 'pcs',
      quantity: 50,
      lowStockThreshold: 5
    });
    expect(prod.status).toBe(201);
    productId = prod.body.data.id;
    expect(prod.body.data.quantity_in_stock).toBe(50);
  });
});

describe('API: dashboard/sales agreement', () => {
  test('dashboard summary and sales history agree on the same window', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const [summary, sales] = await Promise.all([
      auth(request(app).get('/api/reports/dashboard/summary')).query({ startDate: today, endDate: today }),
      auth(request(app).get('/api/sales')).query({ startDate: today, endDate: today, limit: 200 })
    ]);

    const historyTotal = sales.body.data.reduce((acc, s) => acc + s.total_amount, 0);
    expect(summary.body.data.sales.transactions).toBe(sales.body.data.length);
    expect(summary.body.data.sales.total).toBeCloseTo(historyTotal, 2);
  });
});

describe('API: split payments + reconciliation', () => {
  let splitProductId;

  beforeAll(async () => {
    const prod = await auth(request(app).post('/api/products')).send({
      name: `SplitProd_${suffix}`,
      categoryId,
      supplierId,
      price: 100,
      costPrice: 60,
      unit: 'pcs',
      quantity: 20,
      lowStockThreshold: 5
    });
    splitProductId = prod.body.data.id;
  });

  test('a sale paid across two methods records the split breakdown', async () => {
    const res = await auth(request(app).post('/api/sales')).send({
      items: [{ productId: splitProductId, quantity: 10, unitPrice: 100 }],
      taxRate: 0.18,
      discountAmount: 0,
      paymentMethod: 'cash',
      payments: [
        { method: 'cash', amount: 708 },
        { method: 'upi', amount: 472 }
      ]
    });
    expect(res.status).toBe(201);
    expect(res.body.data.payments).toHaveLength(2);
    const totalPaid = res.body.data.payments.reduce((s, p) => s + p.amount, 0);
    expect(totalPaid).toBeCloseTo(res.body.data.total_amount, 2);
    expect(res.body.data.payments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ method: 'cash', amount: 708 }),
        expect.objectContaining({ method: 'upi', amount: 472 })
      ])
    );
  });

  test('split payments that do not match the total are rejected', async () => {
    const res = await auth(request(app).post('/api/sales')).send({
      items: [{ productId: splitProductId, quantity: 1, unitPrice: 100 }],
      taxRate: 0.18,
      paymentMethod: 'cash',
      payments: [
        { method: 'cash', amount: 100 },
        { method: 'card', amount: 10 }
      ]
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/do not match the sale total/i);
  });

  test('reconciliation returns expected amounts per method for the window', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const res = await auth(request(app).get('/api/sales/reconciliation'))
      .query({ startDate: today, endDate: today });
    expect(res.status).toBe(200);
    expect(res.body.data.expected.cash).toBeGreaterThanOrEqual(708);
    expect(res.body.data.expected.upi).toBeGreaterThanOrEqual(472);
    expect(res.body.data.totalExpected).toBeGreaterThanOrEqual(708 + 472);
  });
});

describe('API: sale → refund → stock → reports consistency', () => {
  test('sale decrements stock and appears in dashboard summary', async () => {
    const res = await auth(request(app).post('/api/sales')).send({
      items: [{ productId, quantity: 10, unitPrice: 100 }],
      taxRate: 0.18,
      paymentMethod: 'cash'
    });
    expect(res.status).toBe(201);
    saleId = res.body.data.id;
    saleItemId = res.body.data.items[0].id;
    expect(res.body.data.total_amount).toBeCloseTo(1180, 2);
    expect(res.body.data.items).toHaveLength(1);

    const product = await auth(request(app).get(`/api/products/${productId}`));
    expect(product.body.data.quantity_in_stock).toBe(40);

    const today = new Date().toISOString().slice(0, 10);
    const summary = await auth(request(app).get('/api/reports/dashboard/summary'))
      .query({ startDate: today, endDate: today });
    expect(summary.status).toBe(200);
    expect(summary.body.data.sales.transactions).toBeGreaterThanOrEqual(1);
    expect(summary.body.data.sales.total).toBeGreaterThanOrEqual(1180);
  });

  test('sale cannot exceed available stock', async () => {
    const res = await auth(request(app).post('/api/sales')).send({
      items: [{ productId, quantity: 9999, unitPrice: 100 }],
      paymentMethod: 'cash'
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/insufficient stock/i);
  });

  test('refund restores stock and keeps the sale on record', async () => {
    const res = await auth(request(app).post('/api/refunds')).send({
      saleId,
      items: [{ saleItemId, quantity: 4 }],
      reason: 'integration test return'
    });
    expect(res.status).toBe(201);
    expect(res.body.data.refund_amount).toBeCloseTo(472, 2);

    const product = await auth(request(app).get(`/api/products/${productId}`));
    expect(product.body.data.quantity_in_stock).toBe(44);

    const sale = await auth(request(app).get(`/api/sales/${saleId}`));
    expect(sale.body.data.id).toBe(saleId);

    const adjustments = await auth(request(app).get(`/api/stock-adjustments/product/${productId}`));
    const changes = adjustments.body.data.map(a => a.quantity_change);
    expect(changes).toContain(-10);
    expect(changes).toContain(4);
  });

  test('refunding more than purchased is rejected', async () => {
    const res = await auth(request(app).post('/api/refunds')).send({
      saleId,
      items: [{ saleItemId, quantity: 999 }]
    });
    expect(res.status).toBe(400);
  });

  test('category sales report returns real category names', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const res = await auth(request(app).get('/api/reports/sales/by-category'))
      .query({ startDate: today, endDate: today });
    expect(res.status).toBe(200);
    const catRow = res.body.data.report.find(c => c.category === `TestCat_${suffix}`);
    expect(catRow).toBeTruthy();
    expect(catRow.total_sales).toBeGreaterThan(0);
  });

  test('dashboard summary and sales history agree on the same window', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const [summary, sales] = await Promise.all([
      auth(request(app).get('/api/reports/dashboard/summary')).query({ startDate: today, endDate: today }),
      auth(request(app).get('/api/sales')).query({ startDate: today, endDate: today, limit: 200 })
    ]);

    const historyTotal = sales.body.data.reduce((acc, s) => acc + s.total_amount, 0);
    expect(summary.body.data.sales.transactions).toBe(sales.body.data.length);
    expect(summary.body.data.sales.total).toBeCloseTo(historyTotal, 2);
  });
});