import db from '../config/database.js';
import { generateId } from '../utils/helpers.js';
import { buildFtsQuery } from '../utils/search.js';

export const Supplier = {
  create: (name, contactPerson, phone, email, address) => {
    const id = generateId();
    const stmt = db.prepare(`
      INSERT INTO suppliers (id, name, contact_person, phone, email, address)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, name, contactPerson || null, phone || null, email || null, address || null);
    return Supplier.findById(id);
  },

  findById: (id) => {
    const stmt = db.prepare('SELECT * FROM suppliers WHERE id = ?');
    return stmt.get(id);
  },

  findByName: (name) => {
    const stmt = db.prepare('SELECT * FROM suppliers WHERE name = ?');
    return stmt.get(name);
  },

  getAll: (limit = 50, offset = 0) => {
    const stmt = db.prepare(`
      SELECT * FROM suppliers
      ORDER BY name ASC
      LIMIT ? OFFSET ?
    `);
    return stmt.all(limit, offset);
  },

  update: (id, name, contactPerson, phone, email, address) => {
    const stmt = db.prepare(`
      UPDATE suppliers
      SET name = COALESCE(?, name),
          contact_person = COALESCE(?, contact_person),
          phone = COALESCE(?, phone),
          email = COALESCE(?, email),
          address = COALESCE(?, address),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    stmt.run(name || null, contactPerson || null, phone || null, email || null, address || null, id);
    return Supplier.findById(id);
  },

  delete: (id) => {
    // Check if supplier has products or purchases
    const productsStmt = db.prepare('SELECT COUNT(*) as count FROM products WHERE supplier_id = ?');
    const productsResult = productsStmt.get(id);
    
    if (productsResult.count > 0) {
      return { success: false, message: 'Cannot delete supplier with linked products' };
    }

    const purchasesStmt = db.prepare('SELECT COUNT(*) as count FROM purchases WHERE supplier_id = ?');
    const purchasesResult = purchasesStmt.get(id);
    
    if (purchasesResult.count > 0) {
      return { success: false, message: 'Cannot delete supplier with purchase records' };
    }

    const deleteStmt = db.prepare('DELETE FROM suppliers WHERE id = ?');
    const deleteResult = deleteStmt.run(id);
    return { success: deleteResult.changes > 0, message: 'Supplier deleted successfully' };
  },

  count: () => {
    const stmt = db.prepare('SELECT COUNT(*) as count FROM suppliers');
    return stmt.get().count;
  },

  getWithProductCount: (limit = 50, offset = 0) => {
    const stmt = db.prepare(`
      SELECT s.*,
             COUNT(DISTINCT p.id) as product_count,
             COUNT(DISTINCT pu.id) as purchase_count
      FROM suppliers s
      LEFT JOIN products p ON s.id = p.supplier_id
      LEFT JOIN purchases pu ON s.id = pu.supplier_id
      GROUP BY s.id
      ORDER BY s.name ASC
      LIMIT ? OFFSET ?
    `);
    return stmt.all(limit, offset);
  },

  search: (searchTerm, limit = 50, offset = 0) => {
    const stmt = db.prepare(`
      SELECT s.*
      FROM suppliers s
      JOIN suppliers_fts fts ON fts.rowid = s.rowid
      WHERE suppliers_fts MATCH ?
      ORDER BY fts.rank ASC, s.name ASC
      LIMIT ? OFFSET ?
    `);
    return stmt.all(buildFtsQuery(searchTerm), limit, offset);
  }
};
