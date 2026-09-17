import db from '../config/database.js';
import { buildFtsQuery } from '../utils/search.js';

// Cross-entity FTS5 search across products, categories, suppliers, and users.
// Returns grouped results limited per type, ranked by FTS relevance.
export const Search = {
  global: (term, { storeId = null, canReadUsers = false, includeEmails = false, limit = 10 } = {}) => {
    const query = buildFtsQuery(term);
    if (!query) return { products: [], categories: [], suppliers: [], users: [] };

    const products = db.prepare(`
      SELECT p.id, p.name, p.barcode, p.price, p.quantity_in_stock,
             c.name as category_name, 'product' as type
      FROM products_fts fts
      JOIN products p ON p.rowid = fts.rowid
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE products_fts MATCH ?
      ${storeId ? 'AND (p.store_id = ? OR p.store_id IS NULL)' : ''}
      ORDER BY fts.rank ASC
      LIMIT ?
    `).all(...(storeId ? [query, storeId, limit] : [query, limit]));

    const categories = db.prepare(`
      SELECT c.id, c.name, NULL as barcode, c.description, 'category' as type
      FROM categories_fts fts
      JOIN categories c ON c.rowid = fts.rowid
      WHERE categories_fts MATCH ?
      ORDER BY fts.rank ASC
      LIMIT ?
    `).all(query, limit);

    const suppliers = db.prepare(`
      SELECT s.id, s.name, NULL as barcode, s.contact_person, s.phone, 'supplier' as type
      FROM suppliers_fts fts
      JOIN suppliers s ON s.rowid = fts.rowid
      WHERE suppliers_fts MATCH ?
      ORDER BY fts.rank ASC
      LIMIT ?
    `).all(query, limit);

    // User search is sensitive (usernames + emails). It is only surfaced to
    // callers holding the users:read permission, and even then scoped to the
    // caller's store so a manager cannot enumerate staff at other locations.
    // Emails are only returned to admins.
    let users = [];
    if (canReadUsers) {
      users = db.prepare(`
        SELECT u.id,
               u.username as name,
               ${includeEmails ? 'u.email' : 'NULL as email'},
               'user' as type
        FROM users_fts fts
        JOIN users u ON u.rowid = fts.rowid
        WHERE users_fts MATCH ?
        ${storeId ? 'AND (u.store_id = ? OR u.store_id IS NULL)' : ''}
        ORDER BY fts.rank ASC
        LIMIT ?
      `).all(...(storeId ? [query, storeId, limit] : [query, limit]));
    }

    return { products, categories, suppliers, users };
  }
};