import db from '../config/database.js';
import { generateId } from '../utils/helpers.js';
import { AppError } from '../middleware/errorHandler.js';
import { Product } from './Product.js';
import { StockAdjustment } from './StockAdjustment.js';

const generateRefundNumber = () => {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const ms = now.getMilliseconds().toString().padStart(3, '0');
  const rnd = generateId().slice(0, 4).toUpperCase();
  return `REF-${dateStr}-${timeStr}-${ms}-${rnd}`;
};

export const Refund = {
  create: (saleId, items, reason, processedBy, storeId = null, idempotencyKey = null) => {
    const runRefund = db.transaction(() => {
      const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(saleId);
      if (!sale) throw new AppError('Sale not found', 404);

      const aggregated = new Map();
      for (const item of items) {
        const existing = aggregated.get(item.saleItemId);
        if (existing) {
          existing.quantity += item.quantity;
        } else {
          aggregated.set(item.saleItemId, { ...item });
        }
      }
      const mergedItems = Array.from(aggregated.values());

      let totalRefund = 0;
      const refundItems = [];

      // Pre-query quantity already refunded per sale item (inside the transaction,
      // so a concurrent/second refund on the same line cannot double-pay).
      const alreadyRefundedStmt = db.prepare(`
        SELECT sale_item_id, SUM(quantity) as total_refunded
        FROM refund_items
        WHERE refund_id IN (SELECT id FROM refunds WHERE sale_id = ?)
        GROUP BY sale_item_id
      `);
      const alreadyRefundedMap = new Map(
        alreadyRefundedStmt.all(saleId).map(r => [r.sale_item_id, r.total_refunded])
      );

      mergedItems.forEach(item => {
        const saleItem = db.prepare('SELECT * FROM sale_items WHERE id = ? AND sale_id = ?').get(item.saleItemId, saleId);
        if (!saleItem) throw new AppError(`Sale item ${item.saleItemId} not found in this sale`, 400);

        if (item.quantity > saleItem.quantity) {
          throw new AppError(`Cannot refund ${item.quantity} — only ${saleItem.quantity} were purchased`, 400);
        }

        const alreadyRefunded = alreadyRefundedMap.get(item.saleItemId) || 0;
        if (alreadyRefunded + item.quantity > saleItem.quantity) {
          throw new AppError(`Cannot refund ${item.quantity} — already refunded ${alreadyRefunded} of ${saleItem.quantity} purchased`, 400);
        }

        const product = db.prepare('SELECT * FROM products WHERE id = ?').get(saleItem.product_id);
        if (!product) throw new AppError(`Product ${saleItem.product_id} not found`, 404);

        const unitPrice = saleItem.unit_price;
        const totalPrice = item.quantity * unitPrice;
        totalRefund += totalPrice;

        const prevQty = product.quantity_in_stock;
        Product.updateStock(saleItem.product_id, item.quantity, 'refund');
        const newQty = prevQty + item.quantity;

        StockAdjustment.log({
          productId: saleItem.product_id,
          quantityChange: item.quantity,
          previousQuantity: prevQty,
          newQuantity: newQty,
          reason: 'sale_return',
          referenceId: saleId,
          referenceType: 'sale',
          notes: reason || 'Refund processed',
          adjustedBy: processedBy,
          storeId: storeId || sale.store_id || null
        });

        refundItems.push({
          saleItemId: item.saleItemId,
          productId: saleItem.product_id,
          quantity: item.quantity,
          unitPrice,
          totalPrice
        });
      });

      const id = generateId();
      const refundNumber = generateRefundNumber();

      // Refund the amount the customer actually paid: the returned items' share
      // of subtotal plus the same proportional tax, minus any proportional
      // discount. Without this, a refund would shortchange the customer by
      // returning only the pre-tax line total.
      const share = sale.subtotal > 0 ? totalRefund / sale.subtotal : 0;
      const refundTax = (sale.tax_amount || 0) * share;
      const refundDiscount = (sale.discount_amount || 0) * share;
      const refundAmount = Math.min(
        Math.max(0, totalRefund + refundTax - refundDiscount),
        sale.total_amount
      );

      db.prepare(`
        INSERT INTO refunds (id, refund_number, sale_id, store_id, refund_amount, reason, refund_method, processed_by, idempotency_key)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, refundNumber, saleId, storeId || sale.store_id || null, refundAmount, reason || null, sale.payment_method, processedBy, idempotencyKey || null);

      refundItems.forEach(item => {
        db.prepare(`
          INSERT INTO refund_items (id, refund_id, sale_item_id, product_id, quantity, unit_price, total_price)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(generateId(), id, item.saleItemId, item.productId, item.quantity, item.unitPrice, item.totalPrice);
      });

      return Refund.findById(id);
    });

    return runRefund();
  },

  findById: (id) => {
    const stmt = db.prepare(`
      SELECT r.*, u.username as processed_by_name, s.invoice_number, st.name as store_name
      FROM refunds r
      LEFT JOIN users u ON r.processed_by = u.id
      LEFT JOIN sales s ON r.sale_id = s.id
      LEFT JOIN stores st ON r.store_id = st.id
      WHERE r.id = ?
    `);
    return stmt.get(id);
  },

  getBySaleId: (saleId) => {
    const stmt = db.prepare(`
      SELECT r.*, u.username as processed_by_name
      FROM refunds r
      LEFT JOIN users u ON r.processed_by = u.id
      WHERE r.sale_id = ?
      ORDER BY r.created_at DESC
    `);
    return stmt.all(saleId);
  },

  getAll: (filters = {}, limit = 50, offset = 0) => {
    let query = `
      SELECT r.*, u.username as processed_by_name, s.invoice_number, st.name as store_name
      FROM refunds r
      LEFT JOIN users u ON r.processed_by = u.id
      LEFT JOIN sales s ON r.sale_id = s.id
      LEFT JOIN stores st ON r.store_id = st.id
      WHERE 1=1
    `;
    const params = [];

    if (filters.storeId) {
      query += ' AND (r.store_id = ? OR r.store_id IS NULL)';
      params.push(filters.storeId);
    }

    if (filters.startDate) {
      query += ' AND DATE(r.created_at) >= ?';
      params.push(filters.startDate);
    }

    if (filters.endDate) {
      query += ' AND DATE(r.created_at) <= ?';
      params.push(filters.endDate);
    }

    if (filters.processedBy) {
      query += ' AND r.processed_by = ?';
      params.push(filters.processedBy);
    }

    query += ' ORDER BY r.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    return db.prepare(query).all(...params);
  },

  count: (storeId = null) => {
    const stmt = storeId
      ? db.prepare('SELECT COUNT(*) as count FROM refunds WHERE store_id = ? OR store_id IS NULL')
      : db.prepare('SELECT COUNT(*) as count FROM refunds');
    return stmt.get(...(storeId ? [storeId] : [])).count;
  },

  getRefundItems: (refundId) => {
    const stmt = db.prepare(`
      SELECT ri.*, p.name as product_name
      FROM refund_items ri
      LEFT JOIN products p ON ri.product_id = p.id
      WHERE ri.refund_id = ?
    `);
    return stmt.all(refundId);
  },

  getTotalByDateRange: (startDate, endDate, storeId = null) => {
    return db.prepare(`
      SELECT COALESCE(SUM(refund_amount), 0) as total, COUNT(*) as count
      FROM refunds
      WHERE DATE(created_at) >= ? AND DATE(created_at) <= ?
        ${storeId ? 'AND (store_id = ? OR store_id IS NULL)' : ''}
    `).get(...(storeId ? [startDate, endDate, storeId] : [startDate, endDate]));
  }
};
