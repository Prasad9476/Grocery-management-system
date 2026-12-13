import db from '../config/database.js';
import { generateId } from '../utils/helpers.js';
import { buildFtsQuery } from '../utils/search.js';

export const User = {
  create: (username, email, password, role = 'staff', storeId = null) => {
    const id = generateId();
    const stmt = db.prepare(`
      INSERT INTO users (id, username, email, password, role, store_id)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, username, email, password, role, storeId || null);
    return User.findById(id);
  },

  findById: (id) => {
    const stmt = db.prepare(`
      SELECT u.*, s.name as store_name
      FROM users u
      LEFT JOIN stores s ON u.store_id = s.id
      WHERE u.id = ?
    `);
    return stmt.get(id);
  },

  findByEmail: (email) => {
    const stmt = db.prepare(`
      SELECT u.*, s.name as store_name
      FROM users u
      LEFT JOIN stores s ON u.store_id = s.id
      WHERE u.email = ?
    `);
    return stmt.get(email);
  },

  findByUsername: (username) => {
    const stmt = db.prepare(`
      SELECT u.*, s.name as store_name
      FROM users u
      LEFT JOIN stores s ON u.store_id = s.id
      WHERE u.username = ?
    `);
    return stmt.get(username);
  },

  getAll: (limit = 50, offset = 0) => {
    const stmt = db.prepare(`
      SELECT u.id, u.username, u.email, u.role, u.store_id, s.name as store_name, u.created_at, u.updated_at
      FROM users u
      LEFT JOIN stores s ON u.store_id = s.id
      ORDER BY u.created_at DESC
      LIMIT ? OFFSET ?
    `);
    return stmt.all(limit, offset);
  },

  update: (id, data) => {
    const { username, email, role, storeId } = data;
    const stmt = db.prepare(`
      UPDATE users
      SET username = COALESCE(?, username),
          email = COALESCE(?, email),
          role = COALESCE(?, role),
          store_id = COALESCE(?, store_id),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    stmt.run(username || null, email || null, role || null, storeId || null, id);
    return User.findById(id);
  },

  delete: (id) => {
    const stmt = db.prepare('DELETE FROM users WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  },

  // Soft-deactivate so existing tokens stop working on the next request
  // (authenticate rejects inactive users). Preserves the audit trail.
  deactivate: (id) => {
    const stmt = db.prepare(
      'UPDATE users SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
    );
    const result = stmt.run(id);
    return result.changes > 0;
  },

  count: () => {
    const stmt = db.prepare('SELECT COUNT(*) as count FROM users');
    return stmt.get().count;
  },

  // FTS5-based rank-ordered search across username + email.
  search: (term, limit = 20) => {
    const stmt = db.prepare(`
      SELECT u.id, u.username, u.email, u.role, u.store_id, s.name as store_name
      FROM users u
      JOIN users_fts fts ON fts.rowid = u.rowid
      LEFT JOIN stores s ON u.store_id = s.id
      WHERE users_fts MATCH ?
      ORDER BY fts.rank ASC, u.created_at DESC
      LIMIT ?
    `);
    return stmt.all(buildFtsQuery(term), limit);
  }
};
