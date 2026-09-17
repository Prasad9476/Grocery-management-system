import db from '../config/database.js';
import { generateId, generatePurchaseNumber } from '../utils/helpers.js';
import { broadcastStockUpdate } from '../utils/realtime.js';

const TRANSFER_PREFIX = 'XFR';

// Reuse the document-number generator style for transfer numbers.
export const generateTransferNumber = () => {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const ms = now.getMilliseconds().toString().padStart(3, '0');
  const rnd = generateId().slice(0, 4).toUpperCase();
  return `${TRANSFER_PREFIX}-${dateStr}-${timeStr}-${ms}-${rnd}`;
};

export const Transfer = {
  // Atomically relocate a product to another store. In this schema products
  // are single global rows (barcode is globally unique, each product has one
  // store_id), so moving stock between stores means relocating the product
  // record — and its remaining quantity — to the destination store. Uses a
  // single transaction so the ownership change and its audit trail can never
  // drift apart.
  create: ({ productId, fromStoreId, toStoreId, quantity, transferredBy, notes = null, idempotencyKey = null }) => {
    if (fromStoreId === toStoreId) {
      throw new Error('Source and destination stores must be different');
    }
    if (!quantity || quantity <= 0) {
      throw new Error('Quantity must be positive');
    }

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
    if (!product) throw new Error('Product not found');
    if (product.store_id !== fromStoreId) {
      throw new Error('Product does not belong to the source store');
    }
    if (product.quantity_in_stock < quantity) {
      throw new Error(`Insufficient stock in source store (${product.quantity_in_stock} available)`);
    }
    if (quantity !== product.quantity_in_stock) {
      throw new Error(
        `Partial transfers are not supported — this product belongs entirely to one store. ` +
        `Requested ${quantity} units but the product has ${product.quantity_in_stock}. ` +
        `To split stock, create separate products for each store.`
      );
    }

    // The destination store must exist.
    const dest = db.prepare('SELECT id FROM stores WHERE id = ?').get(toStoreId);
    if (!dest) throw new Error('Destination store not found');

    const transferNumber = generateTransferNumber();
    const id = generateId();

    const tx = db.transaction(() => {
      // Relocate the product to the destination store. The whole remaining
      // stock moves with it (products cannot be split across stores in this
      // single-row schema).
      db.prepare(`
        UPDATE products SET store_id = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(toStoreId, productId);

      // Source-store audit row (negative change — product left this store)
      db.prepare(`
        INSERT INTO stock_adjustments
          (id, product_id, quantity_change, previous_quantity, new_quantity, reason, reference_id, reference_type, notes, adjusted_by, store_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(generateId(), productId, -quantity, quantity, 0,
        'other', id, 'transfer', notes ? `Transfer out · ${notes}` : 'Transfer out', transferredBy, fromStoreId);

      // Destination-store audit row (positive change — product now here)
      db.prepare(`
        INSERT INTO stock_adjustments
          (id, product_id, quantity_change, previous_quantity, new_quantity, reason, reference_id, reference_type, notes, adjusted_by, store_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(generateId(), productId, quantity, 0, quantity,
        'other', id, 'transfer', notes ? `Transfer in · ${notes}` : 'Transfer in', transferredBy, toStoreId);

      db.prepare(`
        INSERT INTO transfers (id, transfer_number, product_id, from_store_id, to_store_id,
                               quantity, transferred_by, notes, idempotency_key)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, transferNumber, productId, fromStoreId, toStoreId, quantity, transferredBy, notes || null, idempotencyKey || null);
    });

    tx();

    // Broadcast live stock update to connected clients (destination store's room).
    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
    try {
      broadcastStockUpdate({
        productId: updated.id,
        productName: updated.name,
        quantityInStock: updated.quantity_in_stock,
        previousQuantity: product.quantity_in_stock,
        storeId: updated.store_id,
        reason: 'transfer'
      });
    } catch { /* broadcasts never break a transfer */ }

    return Transfer.findById(id);
  },

  findById: (id) => {
    return db.prepare(`
      SELECT t.*,
             p.name as product_name, p.barcode, p.unit,
             fs.name as from_store_name,
             ts.name as to_store_name,
             u.username as transferred_by_name
      FROM transfers t
      JOIN products p ON t.product_id = p.id
      JOIN stores fs ON t.from_store_id = fs.id
      JOIN stores ts ON t.to_store_id = ts.id
      LEFT JOIN users u ON t.transferred_by = u.id
      WHERE t.id = ?
    `).get(id);
  },

  getAll: ({ storeId = null, limit = 100, offset = 0 } = {}) => {
    let query = `
      SELECT t.*,
             p.name as product_name, p.barcode, p.unit,
             fs.name as from_store_name,
             ts.name as to_store_name,
             u.username as transferred_by_name
      FROM transfers t
      JOIN products p ON t.product_id = p.id
      JOIN stores fs ON t.from_store_id = fs.id
      JOIN stores ts ON t.to_store_id = ts.id
      LEFT JOIN users u ON t.transferred_by = u.id
      WHERE 1=1
    `;
    const params = [];
    if (storeId) {
      query += ' AND (t.from_store_id = ? OR t.to_store_id = ?)';
      params.push(storeId, storeId);
    }
    query += ' ORDER BY t.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const stmt = db.prepare(query);
    return stmt.all(...params);
  },
};