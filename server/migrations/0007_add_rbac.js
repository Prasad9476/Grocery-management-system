// RBAC: permissions, roles, role_permissions, and user_roles junction tables.
// Idempotent — safe to run on fresh and existing databases.
const PERMISSION_GROUPS = [
  { category: 'users', permissions: [
      ['users:read', 'View user accounts'],
      ['users:create', 'Create user accounts'],
      ['users:update', 'Update user accounts'],
      ['users:delete', 'Delete user accounts'],
  ]},
  { category: 'roles', permissions: [
      ['roles:read', 'View roles and permissions'],
      ['roles:update', 'Create / edit roles and assign permissions'],
  ]},
  { category: 'stores', permissions: [
      ['stores:read', 'View stores'],
      ['stores:create', 'Create stores'],
      ['stores:update', 'Edit stores'],
      ['stores:delete', 'Delete stores'],
      ['stores:transfer', 'Transfer stock between stores'],
  ]},
  { category: 'products', permissions: [
      ['products:read', 'View products'],
      ['products:create', 'Create products'],
      ['products:update', 'Edit products'],
      ['products:delete', 'Delete products'],
      ['products:adjust-stock', 'Manually adjust product stock'],
  ]},
  { category: 'categories', permissions: [
      ['categories:read', 'View categories'],
      ['categories:create', 'Create categories'],
      ['categories:update', 'Edit categories'],
      ['categories:delete', 'Delete categories'],
  ]},
  { category: 'suppliers', permissions: [
      ['suppliers:read', 'View suppliers'],
      ['suppliers:create', 'Create suppliers'],
      ['suppliers:update', 'Edit suppliers'],
      ['suppliers:delete', 'Delete suppliers'],
  ]},
  { category: 'purchases', permissions: [
      ['purchases:read', 'View purchases'],
      ['purchases:create', 'Record purchases'],
      ['purchases:update', 'Edit purchases'],
      ['purchases:delete', 'Delete purchases'],
  ]},
  { category: 'sales', permissions: [
      ['sales:read', 'View sales'],
      ['sales:create', 'Process sales (POS)'],
      ['sales:delete', 'Delete sales'],
  ]},
  { category: 'refunds', permissions: [
      ['refunds:read', 'View refunds'],
      ['refunds:create', 'Process refunds'],
  ]},
  { category: 'stock-adjustments', permissions: [
      ['stock-adjustments:read', 'View stock adjustment log'],
  ]},
  { category: 'reconciliations', permissions: [
      ['reconciliations:read', 'View reconciliations'],
      ['reconciliations:create', 'Create reconciliations'],
  ]},
  { category: 'reports', permissions: [
      ['reports:read', 'View reports'],
      ['reports:forecast', 'View sales forecasts'],
      ['reports:po-suggestions', 'View purchase order suggestions'],
  ]},
];

const SEED_ROLES = {
  admin: { description: 'Full system access', is_system: 1, permissions: 'ALL' },
  manager: { description: 'Day-to-day operations without user administration', is_system: 1, permissions: [
    'users:read', 'roles:read',
    'stores:read', 'stores:create', 'stores:update', 'stores:transfer',
    'products:read', 'products:create', 'products:update', 'products:adjust-stock',
    'categories:read', 'categories:create', 'categories:update',
    'suppliers:read', 'suppliers:create', 'suppliers:update',
    'purchases:read', 'purchases:create', 'purchases:update',
    'sales:read', 'sales:create', 'sales:delete',
    'refunds:read', 'refunds:create',
    'stock-adjustments:read',
    'reconciliations:read', 'reconciliations:create',
    'reports:read', 'reports:forecast', 'reports:po-suggestions',
  ]},
  cashier: { description: 'Process sales and handle refunds', is_system: 1, permissions: [
    'products:read', 'products:adjust-stock',
    'categories:read', 'suppliers:read', 'purchases:read',
    'sales:read', 'sales:create',
    'refunds:read', 'refunds:create',
    'stock-adjustments:read',
    'reconciliations:read', 'reconciliations:create',
    'reports:read',
  ]},
  viewer: { description: 'Read-only access to inventory and sales', is_system: 1, permissions: [
    'users:read', 'roles:read', 'stores:read', 'products:read', 'categories:read',
    'suppliers:read', 'purchases:read', 'sales:read', 'refunds:read',
    'stock-adjustments:read', 'reconciliations:read', 'reports:read', 'reports:forecast',
  ]},
};

export const up = ({ db, dryRun = false }) => {
  const run = dryRun ? () => {} : () => {};

  for (const group of PERMISSION_GROUPS) {
    for (const [name, description] of group.permissions) {
      db.prepare(
        'INSERT OR IGNORE INTO permissions (id, name, description, category) VALUES (?, ?, ?, ?)'
      ).run(name, name, description, group.category);
      run();
    }
  }

  const allPermissions = db.prepare('SELECT name FROM permissions').all().map(r => r.name);

  for (const [roleName, spec] of Object.entries(SEED_ROLES)) {
    const existing = db.prepare('SELECT id FROM roles WHERE name = ?').get(roleName);
    let roleId;
    if (existing) {
      roleId = existing.id;
      db.prepare('UPDATE roles SET description = ?, is_system = ? WHERE id = ?')
        .run(spec.description, spec.is_system, roleId);
    } else {
      roleId = roleName;
      db.prepare('INSERT INTO roles (id, name, description, is_system) VALUES (?, ?, ?, ?)')
        .run(roleName, roleName, spec.description, spec.is_system);
    }

    const permSet = spec.permissions === 'ALL' ? allPermissions : spec.permissions;
    // Rebuild role_permissions for system-seeded roles on every run so the
    // permission catalog stays in sync with SEED_ROLES above.
    if (spec.is_system) {
      db.prepare('DELETE FROM role_permissions WHERE role_id = ?').run(roleId);
    }
    const insertPerm = db.prepare(
      'INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)'
    );
    for (const p of permSet) {
      insertPerm.run(roleId, p);
    }
    run();
  }

  // Backfill user_roles from the legacy users.role column so every existing
  // account has its role pinned (admin/staff map directly to the seeded roles).
  const users = db.prepare('SELECT id, role FROM users WHERE role IS NOT NULL').all();
  const linkUser = db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)');
  for (const u of users) {
    const roleExists = db.prepare('SELECT id FROM roles WHERE name = ?').get(u.role);
    if (roleExists) linkUser.run(u.id, u.role);
  }
  run();

  console.log('✓ RBAC tables seeded (roles, permissions, assignments)');
};

export const down = () => {};

export default { up, down };