import db from '../config/database.js';
import { generateId } from '../utils/helpers.js';
import { buildFtsQuery } from '../utils/search.js';

export const Category = {
  create: (name, description) => {
    const id = generateId();
    const stmt = db.prepare(`
      INSERT INTO categories (id, name, description)
      VALUES (?, ?, ?)
    `);
    stmt.run(id, name, description || null);
    return Category.findById(id);
  },

  findById: (id) => {
    const stmt = db.prepare('SELECT * FROM categories WHERE id = ?');
    return stmt.get(id);
  },

  findByName: (name) => {
    const stmt = db.prepare('SELECT * FROM categories WHERE name = ?');
    return stmt.get(name);
  },

  getAll: (limit = 50, offset = 0) => {
    const stmt = db.prepare(`
      SELECT * FROM categories
      ORDER BY name ASC
      LIMIT ? OFFSET ?
    `);
    return stmt.all(limit, offset);
  },

  update: (id, name, description) => {
    const stmt = db.prepare(`
      UPDATE categories
      SET name = COALESCE(?, name),
          description = COALESCE(?, description),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    stmt.run(name || null, description || null, id);
    return Category.findById(id);
  },

  delete: (id) => {
    // Check if category has products
    const stmt = db.prepare('SELECT COUNT(*) as count FROM products WHERE category_id = ?');
    const result = stmt.get(id);
    
    if (result.count > 0) {
      return { success: false, message: 'Cannot delete category with products' };
    }

    const deleteStmt = db.prepare('DELETE FROM categories WHERE id = ?');
    const deleteResult = deleteStmt.run(id);
    return { success: deleteResult.changes > 0, message: 'Category deleted successfully' };
  },

  count: () => {
    const stmt = db.prepare('SELECT COUNT(*) as count FROM categories');
    return stmt.get().count;
  },

  getWithProductCount: (limit = 50, offset = 0) => {
    const stmt = db.prepare(`
      SELECT c.*,
             COUNT(p.id) as product_count
      FROM categories c
      LEFT JOIN products p ON c.id = p.category_id
      GROUP BY c.id
      ORDER BY c.name ASC
      LIMIT ? OFFSET ?
    `);
    return stmt.all(limit, offset);
  },

  // FTS5-based rank-ordered search across name + description.
  search: (term, limit = 20) => {
    const stmt = db.prepare(`
      SELECT c.id, c.name, c.description
      FROM categories c
      JOIN categories_fts fts ON fts.rowid = c.rowid
      WHERE categories_fts MATCH ?
      ORDER BY fts.rank ASC, c.name ASC
      LIMIT ?
    `);
    return stmt.all(buildFtsQuery(term), limit);
  }
};
