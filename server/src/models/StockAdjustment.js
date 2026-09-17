import db from '../config/database.js';
import { generateId } from '../utils/helpers.js';

export const StockAdjustment = {
  log: ({ productId, quantityChange, previousQuantity, newQuantity, reason, referenceId, referenceType, notes, adjustedBy, storeId }) => {
    const id = generateId();
    const stmt = db.prepare(`
      INSERT INTO stock_adjustments (id, product_id, quantity_change, previous_quantity, new_quantity, reason, reference_id, reference_type, notes, adjusted_by, store_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id, productId, quantityChange, previousQuantity, newQuantity,
      reason, referenceId || null, referenceType || null, notes || null, adjustedBy, storeId || null
    );
    return id;
  },

  getByProduct: (productId, limit = 50, offset = 0) => {
    const stmt = db.prepare(`
      SELECT sa.*, p.name as product_name, u.username as adjusted_by_name
      FROM stock_adjustments sa
      LEFT JOIN products p ON sa.product_id = p.id
      LEFT JOIN users u ON sa.adjusted_by = u.id
      WHERE sa.product_id = ?
      ORDER BY sa.created_at DESC
      LIMIT ? OFFSET ?
    `);
    return stmt.all(productId, limit, offset);
  },

  getAll: (filters = {}, limit = 50, offset = 0) => {
    let query = `
      SELECT sa.*, p.name as product_name, u.username as adjusted_by_name
      FROM stock_adjustments sa
      LEFT JOIN products p ON sa.product_id = p.id
      LEFT JOIN users u ON sa.adjusted_by = u.id
      WHERE 1=1
    `;
    const params = [];

    if (filters.storeId) {
      query += ' AND (sa.store_id = ? OR sa.store_id IS NULL)';
      params.push(filters.storeId);
    }

    if (filters.productId) {
      query += ' AND sa.product_id = ?';
      params.push(filters.productId);
    }

    if (filters.reason) {
      query += ' AND sa.reason = ?';
      params.push(filters.reason);
    }

    if (filters.startDate) {
      query += ' AND DATE(sa.created_at) >= ?';
      params.push(filters.startDate);
    }

    if (filters.endDate) {
      query += ' AND DATE(sa.created_at) <= ?';
      params.push(filters.endDate);
    }

    query += ' ORDER BY sa.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const stmt = db.prepare(query);
    return stmt.all(...params);
  },

  count: (filters = {}) => {
    let query = 'SELECT COUNT(*) as count FROM stock_adjustments WHERE 1=1';
    const params = [];

    if (filters.productId) {
      query += ' AND product_id = ?';
      params.push(filters.productId);
    }

    if (filters.reason) {
      query += ' AND reason = ?';
      params.push(filters.reason);
    }

    return db.prepare(query).get(...params).count;
  }
};
