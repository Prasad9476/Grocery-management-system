import db from '../config/database.js';
import { generateId } from '../utils/helpers.js';

export const Reconciliation = {
  create: ({ shiftDate, cashierId, expectedCash, expectedCard, expectedUpi,
             countedCash, countedCard, countedUpi, varianceTotal, notes, createdBy, storeId }) => {
    const id = generateId();

    db.prepare(`
      INSERT INTO reconciliations
        (id, shift_date, cashier_id, store_id,
         expected_cash, expected_card, expected_upi,
         counted_cash, counted_card, counted_upi,
         variance_total, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, shiftDate, cashierId || null, storeId || null,
      expectedCash, expectedCard, expectedUpi,
      countedCash, countedCard, countedUpi,
      varianceTotal, notes || null, createdBy
    );

    return Reconciliation.findById(id);
  },

  findById: (id) => {
    return db.prepare(`
      SELECT r.*,
             creator.username AS created_by_name,
             cashier.username AS cashier_name
      FROM reconciliations r
      LEFT JOIN users creator ON r.created_by = creator.id
      LEFT JOIN users cashier ON r.cashier_id = cashier.id
      WHERE r.id = ?
    `).get(id);
  },

  getAll: (filters = {}, limit = 50, offset = 0) => {
    let query = `
      SELECT r.*,
             creator.username AS created_by_name,
             cashier.username AS cashier_name,
             st.name AS store_name
      FROM reconciliations r
      LEFT JOIN users creator ON r.created_by = creator.id
      LEFT JOIN users cashier ON r.cashier_id = cashier.id
      LEFT JOIN stores st ON r.store_id = st.id
      WHERE 1=1
    `;
    const params = [];

    if (filters.storeId) {
      query += ' AND (r.store_id = ? OR r.store_id IS NULL)';
      params.push(filters.storeId);
    }

    if (filters.startDate) {
      query += ' AND r.shift_date >= ?';
      params.push(filters.startDate);
    }

    if (filters.endDate) {
      query += ' AND r.shift_date <= ?';
      params.push(filters.endDate);
    }

    if (filters.cashierId) {
      query += ' AND r.cashier_id = ?';
      params.push(filters.cashierId);
    }

    if (filters.createdBy) {
      query += ' AND r.created_by = ?';
      params.push(filters.createdBy);
    }

    query += ' ORDER BY r.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    return db.prepare(query).all(...params);
  },

  count: (filters = {}) => {
    let query = 'SELECT COUNT(*) as count FROM reconciliations WHERE 1=1';
    const params = [];

    if (filters.startDate) {
      query += ' AND shift_date >= ?';
      params.push(filters.startDate);
    }
    if (filters.endDate) {
      query += ' AND shift_date <= ?';
      params.push(filters.endDate);
    }

    return db.prepare(query).get(...params).count;
  }
};
