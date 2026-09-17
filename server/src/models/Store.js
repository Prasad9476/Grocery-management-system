import db from '../config/database.js';
import { generateId } from '../utils/helpers.js';

export const Store = {
  create: (name, address, phone) => {
    const id = generateId();
    const isDefault = db.prepare('SELECT COUNT(*) as count FROM stores').get().count === 0 ? 1 : 0;
    const stmt = db.prepare(`
      INSERT INTO stores (id, name, address, phone, is_default)
      VALUES (?, ?, ?, ?, ?)
    `);
    stmt.run(id, name, address || null, phone || null, isDefault);
    return Store.findById(id);
  },

  findById: (id) => {
    const stmt = db.prepare('SELECT * FROM stores WHERE id = ?');
    return stmt.get(id);
  },

  findByName: (name) => {
    const stmt = db.prepare('SELECT * FROM stores WHERE name = ?');
    return stmt.get(name);
  },

  getAll: (limit = 50, offset = 0) => {
    const stmt = db.prepare(`
      SELECT s.*,
             (SELECT COUNT(*) FROM products WHERE store_id = s.id) as product_count,
             (SELECT COUNT(*) FROM users WHERE store_id = s.id) as user_count
      FROM stores s
      ORDER BY s.name ASC
      LIMIT ? OFFSET ?
    `);
    return stmt.all(limit, offset);
  },

  getActive: () => {
    const stmt = db.prepare('SELECT * FROM stores WHERE is_active = 1 ORDER BY name ASC');
    return stmt.all();
  },

  update: (id, data) => {
    const { name, address, phone, isActive } = data;
    const stmt = db.prepare(`
      UPDATE stores
      SET name = COALESCE(?, name),
          address = COALESCE(?, address),
          phone = COALESCE(?, phone),
          is_active = COALESCE(?, is_active),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    stmt.run(name || null, address || null, phone || null, isActive !== undefined ? (isActive ? 1 : 0) : null, id);
    return Store.findById(id);
  },

  delete: (id) => {
    const store = Store.findById(id);
    if (store?.is_default) {
      return { success: false, message: 'The default store cannot be deleted.' };
    }
    // Reassign all scoped data to the default store so history is preserved,
    // then remove the store row itself. This is the behavior the UI advertises.
    Store.assignAllDataToDefaultStore(id);
    const deleteStmt = db.prepare('DELETE FROM stores WHERE id = ?');
    const result = deleteStmt.run(id);
    return { success: result.changes > 0, message: 'Store deleted. Its data was reassigned to the default store.' };
  },

  count: () => {
    return db.prepare('SELECT COUNT(*) as count FROM stores').get().count;
  },

  getDefault: () => {
    let store = db.prepare('SELECT * FROM stores WHERE is_default = 1').get();
    if (!store) {
      store = db.prepare('SELECT * FROM stores WHERE name = ?').get('Main Store');
    }
    if (!store) {
      const id = generateId();
      db.prepare('INSERT INTO stores (id, name, address, is_default) VALUES (?, ?, ?, 1)')
        .run(id, 'Main Store', '123 Main Street');
      store = Store.findById(id);
    } else if (!store.is_default) {
      db.prepare('UPDATE stores SET is_default = 1 WHERE id = ?').run(store.id);
      store = Store.findById(store.id);
    }
    return store;
  },

  assignAllDataToDefaultStore: (exceptStoreId = null) => {
    const store = Store.getDefault();
    const assign = db.transaction(() => {
      if (exceptStoreId) {
        // Reassign everything currently attached to the store being removed.
        db.prepare('UPDATE users SET store_id = ? WHERE store_id = ?').run(store.id, exceptStoreId);
        db.prepare('UPDATE products SET store_id = ? WHERE store_id = ?').run(store.id, exceptStoreId);
        db.prepare('UPDATE purchases SET store_id = ? WHERE store_id = ?').run(store.id, exceptStoreId);
        db.prepare('UPDATE sales SET store_id = ? WHERE store_id = ?').run(store.id, exceptStoreId);
        db.prepare('UPDATE stock_adjustments SET store_id = ? WHERE store_id = ?').run(store.id, exceptStoreId);
        db.prepare('UPDATE refunds SET store_id = ? WHERE store_id = ?').run(store.id, exceptStoreId);
        db.prepare('UPDATE reconciliations SET store_id = ? WHERE store_id = ?').run(store.id, exceptStoreId);
        db.prepare('UPDATE expiry_check_logs SET store_id = ? WHERE store_id = ?').run(store.id, exceptStoreId);
        return;
      }
      db.prepare('UPDATE users SET store_id = ? WHERE store_id IS NULL').run(store.id);
      db.prepare('UPDATE products SET store_id = ? WHERE store_id IS NULL').run(store.id);
      db.prepare('UPDATE purchases SET store_id = ? WHERE store_id IS NULL').run(store.id);
      db.prepare('UPDATE sales SET store_id = ? WHERE store_id IS NULL').run(store.id);
      db.prepare('UPDATE stock_adjustments SET store_id = ? WHERE store_id IS NULL').run(store.id);
      db.prepare('UPDATE refunds SET store_id = ? WHERE store_id IS NULL').run(store.id);
      db.prepare('UPDATE reconciliations SET store_id = ? WHERE store_id IS NULL').run(store.id);
      db.prepare('UPDATE expiry_check_logs SET store_id = ? WHERE store_id IS NULL').run(store.id);
    });
    assign();
    return store;
  }
};
