import db from '../config/database.js';
import { generateId } from '../utils/helpers.js';

const mapRole = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    is_system: !!row.is_system,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
};

export const Role = {
  create: (name, description = null) => {
    const id = generateId();
    db.prepare('INSERT INTO roles (id, name, description, is_system) VALUES (?, ?, ?, 0)')
      .run(id, name, description || null);
    return Role.findById(id);
  },

  findById: (id) => {
    return mapRole(db.prepare('SELECT * FROM roles WHERE id = ?').get(id));
  },

  findByName: (name) => {
    return mapRole(db.prepare('SELECT * FROM roles WHERE name = ?').get(name));
  },

  getAll: () => {
    const rows = db.prepare(`
      SELECT r.*,
             (SELECT COUNT(*) FROM user_roles ur WHERE ur.role_id = r.id
              UNION ALL SELECT COUNT(*) FROM users u WHERE u.role = r.name) as raw_user_count
      FROM roles r
      ORDER BY r.is_system DESC, r.name ASC
    `).all();
    return rows.map(row => ({
      ...mapRole(row),
      user_count: row.raw_user_count || 0
    }));
  },

  update: (id, data) => {
    const { name, description } = data;
    const stmt = db.prepare(`
      UPDATE roles
      SET name = COALESCE(?, name),
          description = COALESCE(?, description),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    stmt.run(name || null, description || null, id);
    return Role.findById(id);
  },

  setPermissions: (roleId, permissionIds) => {
    db.prepare('DELETE FROM role_permissions WHERE role_id = ?').run(roleId);
    const stmt = db.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
    for (const pid of permissionIds) stmt.run(roleId, pid);
  },

  getPermissions: (roleId) => {
    return db.prepare(`
      SELECT p.id, p.name, p.category, p.description
      FROM permissions p
      JOIN role_permissions rp ON rp.permission_id = p.id
      WHERE rp.role_id = ?
      ORDER BY p.category, p.name
    `).all(roleId);
  },

  getPermissionIds: (roleId) => {
    return db.prepare(`
      SELECT permission_id as id FROM role_permissions WHERE role_id = ?
    `).all(roleId).map(r => r.id);
  },

  delete: (id) => {
    const role = Role.findById(id);
    if (role?.is_system) return { success: false, message: 'System roles cannot be deleted.' };
    const assigned = db.prepare('SELECT COUNT(*) as c FROM user_roles WHERE role_id = ?').get(id).c
      + db.prepare('SELECT COUNT(*) as c FROM users WHERE role = ?').get(role?.name || id).c;
    if (assigned > 0) {
      return { success: false, message: 'Role is assigned to users and cannot be deleted.' };
    }
    db.prepare('DELETE FROM role_permissions WHERE role_id = ?').run(id);
    db.prepare('DELETE FROM roles WHERE id = ?').run(id);
    return { success: true, message: 'Role deleted' };
  }
};

export const Permission = {
  getAll: () => {
    return db.prepare(`
      SELECT * FROM permissions ORDER BY category, name
    `).all();
  },

  getGroups: () => {
    const rows = Permission.getAll();
    const groups = {};
    for (const p of rows) {
      if (!groups[p.category]) groups[p.category] = [];
      groups[p.category].push(p);
    }
    return groups;
  }
};

// ── User role helpers (used by auth middleware) ─────────────────────────────
export const getUserPermissions = (userId, legacyRole) => {
  const roleIds = db.prepare('SELECT role_id FROM user_roles WHERE user_id = ?').all(userId).map(r => r.role_id);
  if (legacyRole) roleIds.push(legacyRole);
  if (roleIds.length === 0) return [];

  const placeholders = roleIds.map(() => '?').join(',');
  const rows = db.prepare(`
    SELECT DISTINCT rp.permission_id as id
    FROM role_permissions rp
    WHERE rp.role_id IN (${placeholders})
  `).all(...roleIds);
  return rows.map(r => r.id);
};

export const getUserRoleNames = (userId, legacyRole) => {
  const roles = db.prepare('SELECT role_id as name FROM user_roles WHERE user_id = ?').all(userId).map(r => r.name);
  if (legacyRole) roles.push(legacyRole);
  return roles;
};