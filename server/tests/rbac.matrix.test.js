import request from 'supertest';
import app from '../src/app.js';
import db, { initializeDatabase } from '../src/config/schema.js';
import { User } from '../src/models/User.js';
import { hashPassword } from '../src/utils/password.js';
import rbacMigration from '../migrations/0007_add_rbac.js';
import migration0009 from '../migrations/0009_event_sourcing_idempotency.js';
import { ROUTE_PERMISSIONS, PUBLIC_ROUTES } from './fixtures/rbacRoutes.js';

import authRoutes from '../src/routes/authRoutes.js';
import userRoutes from '../src/routes/userRoutes.js';
import roleRoutes from '../src/routes/roleRoutes.js';
import storeRoutes from '../src/routes/storeRoutes.js';
import transferRoutes from '../src/routes/transferRoutes.js';
import searchRoutes from '../src/routes/searchRoutes.js';
import productRoutes from '../src/routes/productRoutes.js';
import categoryRoutes from '../src/routes/categoryRoutes.js';
import supplierRoutes from '../src/routes/supplierRoutes.js';
import purchaseRoutes from '../src/routes/purchaseRoutes.js';
import saleRoutes from '../src/routes/saleRoutes.js';
import refundRoutes from '../src/routes/refundRoutes.js';
import stockAdjustmentRoutes from '../src/routes/stockAdjustmentRoutes.js';
import reportRoutes from '../src/routes/reportRoutes.js';
import reconciliationRoutes from '../src/routes/reconciliationRoutes.js';
import whatsappRoutes from '../src/routes/whatsappRoutes.js';
import aiRoutes from '../src/routes/aiRoutes.js';

// Exhaustive RBAC proof, not a spot check. Every registered route is driven
// against every role and the outcome is asserted to be exactly 403 (when the
// role holds none of the route's permissions) or never-403 (when it holds at
// least one). The route inventory itself is derived from the real routers, so
// adding a route without declaring its permission intent fails this suite.

const MOUNTS = [
  ['/api/auth', authRoutes],
  ['/api/users', userRoutes],
  ['/api/roles', roleRoutes],
  ['/api/stores', storeRoutes],
  ['/api/transfers', transferRoutes],
  ['/api/search', searchRoutes],
  ['/api/products', productRoutes],
  ['/api/categories', categoryRoutes],
  ['/api/suppliers', supplierRoutes],
  ['/api/purchases', purchaseRoutes],
  ['/api/sales', saleRoutes],
  ['/api/refunds', refundRoutes],
  ['/api/stock-adjustments', stockAdjustmentRoutes],
  ['/api/reports', reportRoutes],
  ['/api/reconciliations', reconciliationRoutes],
  ['/api/whatsapp', whatsappRoutes],
  ['/api/ai', aiRoutes],
];

const collectRegisteredRoutes = () => {
  const out = [];
  for (const [prefix, router] of MOUNTS) {
    for (const layer of router.stack || []) {
      if (!layer.route) continue;
      const method = Object.keys(layer.route.methods)[0].toUpperCase();
      const path = (prefix + layer.route.path).replace(/\/$/, '') || '/';
      out.push({ method, path });
    }
  }
  return out.filter(r => !PUBLIC_ROUTES.has(`${r.method} ${r.path}`));
};

const FAKE = {
  id: '00000000-0000-4000-8000-000000000000',
  productId: '00000000-0000-4000-8000-000000000001',
  saleId: '00000000-0000-4000-8000-000000000002',
  barcode: '999900001111',
  invoiceNumber: 'INV-FAKE-XYZ',
  purchaseNumber: 'PUR-FAKE-XYZ',
};

const substituteParams = (path) =>
  path.replace(/:([A-Za-z]+)/g, (_, name) => FAKE[name] || FAKE.id);

const registered = collectRegisteredRoutes();

const ROLE_SPECS = {
  admin: { legacyRole: 'admin', pin: [] },
  manager: { legacyRole: 'staff', pin: ['manager'] },
  cashier: { legacyRole: 'staff', pin: ['cashier'] },
  viewer: { legacyRole: 'staff', pin: ['viewer'] },
  staff: { legacyRole: 'staff', pin: [] },
};

let tokens;
let rolePerms;

beforeAll(async () => {
  initializeDatabase();
  rbacMigration.up({ db, dryRun: false });
  migration0009.up({ db, dryRun: false });

  // Drift guard: the fixture must describe every route and nothing else.
  const registeredKeys = new Set(registered.map(r => `${r.method} ${r.path}`));
  const declaredKeys = Object.keys(ROUTE_PERMISSIONS).filter(k => !PUBLIC_ROUTES.has(k));
  const missingFromRouter = declaredKeys.filter(k => !registeredKeys.has(k));
  const missingFromFixture = [...registeredKeys].filter(k => !declaredKeys.includes(k));
  expect(missingFromRouter).toEqual([]);
  expect(missingFromFixture).toEqual([]);

  const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  tokens = {};
  rolePerms = {};

  for (const [role, spec] of Object.entries(ROLE_SPECS)) {
    const user = User.create(
      `rbac_${role}_${suffix}`,
      `rbac_${role}_${suffix}@test.com`,
      await hashPassword('Rbac@123'),
      spec.legacyRole
    );
    for (const r of spec.pin) {
      db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(user.id, r);
    }

    const login = await request(app)
      .post('/api/users/login')
      .send({ email: user.email, password: 'Rbac@123' });
    expect(login.status).toBe(200);
    tokens[role] = login.body.data.token;

    const perms = spec.pin.flatMap(roleName =>
      db.prepare('SELECT role_id FROM user_roles WHERE user_id = ? AND role_id = ?')
        .all(user.id, roleName)
        .map(() => roleName)
    );
    const permNames = new Set();
    for (const roleName of perms) {
      for (const row of db.prepare('SELECT permission_id FROM role_permissions WHERE role_id = ?').all(roleName)) {
        permNames.add(row.permission_id);
      }
    }
    rolePerms[role] = permNames;
  }
});

afterAll(() => {
  db.close();
});

describe('RBAC matrix: every route × every role', () => {
  test.each(registered)('$method $path', async ({ method, path }) => {
    const key = `${method} ${path}`;
    const required = ROUTE_PERMISSIONS[key];
    const resolvedPath = substituteParams(path);

    for (const [role, token] of Object.entries(tokens)) {
      // What SHOULD happen?
      const isAdmin = role === 'admin';
      const holdsAny = required.length === 0 || required.some(p => rolePerms[role].has(p));
      const expectedForbidden = !isAdmin && !holdsAny;

      const req = request(app)[method.toLowerCase()](resolvedPath);
      if (method !== 'GET') req.send({});
      const res = await req.set('Authorization', `Bearer ${token}`);

      if (expectedForbidden) {
        expect(res.status).toBe(403);
        // Must be a permission denial, not e.g. the mutation rate limiter.
        expect(res.body.error && res.body.error.toLowerCase().includes('permission'))
          .toBe(true);
      } else {
        expect(res.status).not.toBe(403);
        expect(res.status).toBeLessThan(500);
      }
    }
  });
});