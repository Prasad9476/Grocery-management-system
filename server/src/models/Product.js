import db from '../config/database.js';
import { generateId } from '../utils/helpers.js';
import { buildFtsQuery } from '../utils/search.js';
import { broadcastStockUpdate } from '../utils/realtime.js';
import { StockAdjustment } from './StockAdjustment.js';
import { ensureSystemUser } from '../config/systemUser.js';

const broadcastIfReady = (productId, previousQuantity, reason) => {
  try {
    const product = Product.findById(productId);
    if (!product) return;
    broadcastStockUpdate({
      productId: product.id,
      productName: product.name,
      quantityInStock: product.quantity_in_stock,
      previousQuantity,
      storeId: product.store_id,
      reason
    });
  } catch { /* broadcasting must never break a save */ }
};

export const Product = {
  create: (data) => {
    const {
      name, barcode, categoryId, supplierId,
      price, costPrice, gstRate, unit, quantity, expiryDate, lowStockThreshold, storeId,
      leadTimeDays, reorderQuantity
    } = data;
    
    const id = generateId();
    const stmt = db.prepare(`
      INSERT INTO products (
        id, name, barcode, category_id, supplier_id, store_id,
        price, cost_price, gst_rate, unit, quantity_in_stock,
        expiry_date, low_stock_threshold, lead_time_days, reorder_quantity
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      id, name, barcode, categoryId, supplierId, storeId || null,
      price, costPrice, gstRate ?? 18, unit, 0,
      expiryDate || null, lowStockThreshold || 10,
      leadTimeDays || 7, reorderQuantity || 0
    );

    // Event-sourced ledger: opening stock is itself an immutable event. Without
    // this genesis row the SUM(quantity_change) invariant would never include
    // the baseline quantity, and the ledger-sync trigger would zero it out on
    // the first subsequent adjustment.
    const initialQty = Number(quantity) || 0;
    if (initialQty !== 0) {
      StockAdjustment.log({
        productId: id,
        quantityChange: initialQty,
        previousQuantity: 0,
        newQuantity: initialQty,
        reason: 'count',
        referenceId: null,
        referenceType: 'product_create',
        notes: 'Initial stock (genesis ledger entry)',
        adjustedBy: data.adjustedBy || ensureSystemUser(),
        storeId: storeId || null
      });
    }

    return Product.findById(id);
  },

  findById: (id) => {
    const stmt = db.prepare(`
      SELECT p.*, c.name as category_name, s.name as supplier_name, st.name as store_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      LEFT JOIN stores st ON p.store_id = st.id
      WHERE p.id = ?
    `);
    return stmt.get(id);
  },

  findByBarcode: (barcode, storeId = null) => {
    const stmt = db.prepare(`
      SELECT p.*, c.name as category_name, s.name as supplier_name, st.name as store_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      LEFT JOIN stores st ON p.store_id = st.id
      WHERE p.barcode = ? ${storeId ? 'AND (p.store_id = ? OR p.store_id IS NULL)' : ''}
    `);
    return storeId ? stmt.get(barcode, storeId) : stmt.get(barcode);
  },

  getAll: (filters = {}, limit = 50, offset = 0) => {
    let query = `
      SELECT p.*, c.name as category_name, s.name as supplier_name, st.name as store_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      LEFT JOIN stores st ON p.store_id = st.id
      WHERE 1=1
    `;
    const params = [];

    if (filters.storeId) {
      query += ' AND (p.store_id = ? OR p.store_id IS NULL)';
      params.push(filters.storeId);
    }

    if (filters.categoryId) {
      query += ' AND p.category_id = ?';
      params.push(filters.categoryId);
    }

    if (filters.supplierId) {
      query += ' AND p.supplier_id = ?';
      params.push(filters.supplierId);
    }

    if (filters.search) {
      query += ' AND p.rowid IN (SELECT rowid FROM products_fts WHERE products_fts MATCH ?)';
      params.push(buildFtsQuery(filters.search));
    }

    if (filters.lowStockOnly) {
      query += ' AND p.quantity_in_stock <= p.low_stock_threshold';
    }

    if (filters.expiredOnly) {
      query += ' AND p.expiry_date IS NOT NULL AND p.expiry_date < CURRENT_DATE';
    }

    query += ' ORDER BY p.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const stmt = db.prepare(query);
    return stmt.all(...params);
  },

  // FTS5-based rank-ordered search across name + barcode (store-scoped).
  search: (term, storeId = null, limit = 20) => {
    const query = `
      SELECT p.id, p.name, p.barcode, p.price, p.quantity_in_stock,
             p.low_stock_threshold, c.name as category_name, st.name as store_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN stores st ON p.store_id = st.id
      JOIN products_fts fts ON fts.rowid = p.rowid
      WHERE products_fts MATCH ?
      ${storeId ? 'AND (p.store_id = ? OR p.store_id IS NULL)' : ''}
      ORDER BY fts.rank LIMIT ?
    `;
    return storeId
      ? db.prepare(query).all(buildFtsQuery(term), storeId, limit)
      : db.prepare(query).all(buildFtsQuery(term), limit);
  },

  update: (id, data) => {
    const {
      name, barcode, categoryId, supplierId,
      price, costPrice, gstRate, unit, expiryDate, lowStockThreshold,
      leadTimeDays, reorderQuantity
    } = data;

    const stmt = db.prepare(`
      UPDATE products
      SET name = COALESCE(?, name),
          barcode = COALESCE(?, barcode),
          category_id = COALESCE(?, category_id),
          supplier_id = COALESCE(?, supplier_id),
          price = COALESCE(?, price),
          cost_price = COALESCE(?, cost_price),
          gst_rate = COALESCE(?, gst_rate),
          unit = COALESCE(?, unit),
          expiry_date = COALESCE(?, expiry_date),
          low_stock_threshold = COALESCE(?, low_stock_threshold),
          lead_time_days = COALESCE(?, lead_time_days),
          reorder_quantity = COALESCE(?, reorder_quantity),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);

    stmt.run(
      name || null, barcode || null, categoryId || null, supplierId || null,
      price || null, costPrice || null, gstRate || null, unit || null,
      expiryDate || null, lowStockThreshold || null,
      leadTimeDays || null, reorderQuantity || null, id
    );

    return Product.findById(id);
  },

  updateStock: (productId, quantityChange, reason = null) => {
    const prev = Product.findById(productId);
    const stmt = db.prepare(`
      UPDATE products
      SET quantity_in_stock = quantity_in_stock + ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    const result = stmt.run(quantityChange, productId);
    if (result.changes > 0) broadcastIfReady(productId, prev?.quantity_in_stock ?? null, reason);
    return result.changes > 0;
  },

  setStock: (productId, quantity, reason = 'manual') => {
    const prev = Product.findById(productId);
    const stmt = db.prepare(`
      UPDATE products
      SET quantity_in_stock = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    const result = stmt.run(quantity, productId);
    if (result.changes > 0) broadcastIfReady(productId, prev?.quantity_in_stock ?? null, reason);
    return result.changes > 0;
  },

  delete: (id) => {
    const stmt = db.prepare('DELETE FROM products WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  },

  count: (storeId = null) => {
    const stmt = storeId
      ? db.prepare('SELECT COUNT(*) as count FROM products WHERE store_id = ? OR store_id IS NULL')
      : db.prepare('SELECT COUNT(*) as count FROM products');
    return stmt.get(...(storeId ? [storeId] : [])).count;
  },

  getLowStockProducts: (storeId = null, limit = 50) => {
    const stmt = db.prepare(`
      SELECT p.*, c.name as category_name, s.name as supplier_name, st.name as store_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      LEFT JOIN stores st ON p.store_id = st.id
      WHERE p.quantity_in_stock <= p.low_stock_threshold
        ${storeId ? 'AND (p.store_id = ? OR p.store_id IS NULL)' : ''}
      ORDER BY p.quantity_in_stock ASC
      LIMIT ?
    `);
    return storeId ? stmt.all(storeId, limit) : stmt.all(limit);
  },

  getExpiryAlerts: (storeId = null, daysThreshold = 30, limit = 50) => {
    const stmt = db.prepare(`
      SELECT p.*, c.name as category_name, s.name as supplier_name, st.name as store_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      LEFT JOIN stores st ON p.store_id = st.id
      WHERE p.expiry_date IS NOT NULL
        AND DATE(p.expiry_date) <= DATE('now', '+' || ? || ' days')
        AND DATE(p.expiry_date) >= CURRENT_DATE
        ${storeId ? 'AND (p.store_id = ? OR p.store_id IS NULL)' : ''}
      ORDER BY p.expiry_date ASC
      LIMIT ?
    `);
    return storeId ? stmt.all(daysThreshold, storeId, limit) : stmt.all(daysThreshold, limit);
  }
};
